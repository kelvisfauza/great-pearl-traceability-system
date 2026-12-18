import { escapeHtml as esc } from '../_shared/escape-html.ts';
import { SITE_NAME, LOGO_URL } from '../_shared/transactional-email-templates/brand.ts';

export interface Staff { id: string; name: string; email: string | null; department: string | null; join_date: string | null }
interface WrittenReport { submitted_at: string; data: Record<string, unknown> }
interface WorkerDay { id: string; on_leave: boolean; suspended: boolean; sign_ins: number; actions: { type: string; count: number }[]; reports: WrittenReport[] }
export interface Task { id: string; employee_id: string; title: string; details: string | null; due_date: string; status: string; completion_note: string | null; completed_at: string | null; created_at: string }
export interface Source { week_start: string; week_end: string; generated_at: string; staff: Staff[]; days: { date: string; holiday: boolean; workers: WorkerDay[] }[]; tasks: Task[] }
export interface DailyEntry { date: string; status: string; required: boolean; submitted: boolean; signIns: number; actions: number; reports: WrittenReport[] }
export interface PersonalReport {
  staff: Staff; weekStart: string; weekEnd: string; asOf: string; provisional: boolean;
  score: number | null; coverage: number; scoreScope: string; requiredDays: number; submittedDays: number;
  taskCount: number; completedTasks: number; onTimeTasks: number;
  tasks: (Task & { result: string; scored: boolean })[]; days: DailyEntry[];
  signIns: number; actions: number; strengths: string[]; improvements: string[];
  html: string; text: string;
}
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
export const kampalaDate = (iso: string) => new Date(Date.parse(iso) + 10800000).toISOString().slice(0, 10);
export function mondayOf(date: string) {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, -(weekday === 0 ? 6 : weekday - 1));
}
const completeReport = (r: WrittenReport) => ['work_completed', 'work_outcomes', 'work_blockers', 'work_next_steps'].every(k => typeof r.data[k] === 'string' && String(r.data[k]).trim().length > 0);

export function personalReport(source: Source, staff: Staff): PersonalReport {
  const today = kampalaDate(source.generated_at);
  const cutoff = Date.parse(`${addDays(source.week_end, 1)}T00:00:00+03:00`);
  const join = staff.join_date ? kampalaDate(staff.join_date) : null;
  const days: DailyEntry[] = source.days.map(day => {
    const worker = day.workers.find(w => w.id === staff.id);
    const weekend = new Date(`${day.date}T12:00:00Z`).getUTCDay() === 0;
    const notJoined = join !== null && day.date < join;
    const reason = notJoined ? 'Before employment' : !worker ? 'No eligible staff record' : worker.on_leave ? 'Approved leave' : worker.suspended ? 'Suspended'
      : day.holiday ? 'Public holiday' : weekend ? 'Sunday' : day.date < '2026-12-02' ? 'Before daily-report requirement' : day.date >= today ? 'Day still open' : null;
    const reports = (worker?.reports ?? []).filter(r => Date.parse(r.submitted_at) <= Date.parse(source.generated_at) && Date.parse(r.submitted_at) < cutoff);
    const submitted = reports.some(completeReport);
    return { date: day.date, required: reason === null, submitted, status: reason ?? (submitted ? 'Submitted' : reports.length ? 'Incomplete report' : 'Missing report'), signIns: Number(worker?.sign_ins ?? 0), actions: (worker?.actions ?? []).reduce((n, a) => n + Number(a.count || 0), 0), reports };
  });
  const tasks = source.tasks.filter(t => t.employee_id === staff.id && Date.parse(t.created_at) < cutoff && Date.parse(t.created_at) <= Date.parse(source.generated_at)).map(task => {
    const day = days.find(d => d.date === task.due_date);
    const scored = task.due_date < today && !!day && !['Approved leave', 'Suspended', 'Public holiday', 'Sunday', 'Before employment', 'No eligible staff record'].includes(day.status);
    const done = task.status === 'done' && !!task.completed_at && Date.parse(task.completed_at) < cutoff && Date.parse(task.completed_at) <= Date.parse(source.generated_at);
    const onTime = done && task.completed_at !== null && kampalaDate(task.completed_at) <= task.due_date;
    return { ...task, scored, result: !scored ? (done ? 'Completed — not scored' : 'Not scored / not yet due') : done ? (onTime ? 'Completed on time' : 'Completed after due date') : 'Outstanding at week cutoff' };
  });
  const requiredDays = days.filter(d => d.required).length;
  const submittedDays = days.filter(d => d.required && d.submitted).length;
  const assessedTasks = tasks.filter(t => t.scored);
  const completedTasks = assessedTasks.filter(t => t.result.startsWith('Completed')).length;
  const onTimeTasks = assessedTasks.filter(t => t.result === 'Completed on time').length;
  const coverage = (assessedTasks.length ? 60 : 0) + (requiredDays ? 40 : 0);
  const earned = (assessedTasks.length ? 60 * completedTasks / assessedTasks.length : 0) + (requiredDays ? 40 * submittedDays / requiredDays : 0);
  const score = coverage ? Math.min(100, Math.max(0, Math.round(earned / coverage * 100))) : null;
  const strengths: string[] = [];
  const improvements: string[] = [];
  if (completedTasks) strengths.push(`${completedTasks} of ${assessedTasks.length} assessed tasks marked complete by the weekly cutoff (${onTimeTasks} on time).`);
  if (submittedDays) strengths.push(`Complete written reports submitted for ${submittedDays} of ${requiredDays} required days.`);
  if (!strengths.length) strengths.push('No completed tasks or complete required daily reports are recorded in the assessed period. This is not proof that no work was done.');
  const missing = days.filter(d => d.required && !d.submitted).map(d => d.date);
  if (missing.length) improvements.push(`Submit or complete daily reports for: ${missing.join(', ')}.`);
  if (assessedTasks.length > completedTasks) improvements.push(`Update ${assessedTasks.length - completedTasks} outstanding assigned tasks with results or a blocker.`);
  if (completedTasks > onTimeTasks) improvements.push('Discuss missed task deadlines and realistic next steps with your manager.');
  if (!assessedTasks.length) improvements.push('No assessable tasks were assigned for this period; task completion cannot be rated.');
  improvements.push('Ask Admin to correct missing records or approved absences before treating this score as a final assessment.');
  const report: PersonalReport = {
    staff, weekStart: source.week_start, weekEnd: source.week_end, asOf: source.generated_at,
    provisional: today <= source.week_end, score, coverage,
    scoreScope: coverage === 100 ? 'Tasks and reporting' : coverage === 40 ? 'Reporting only — task evidence unavailable' : coverage === 60 ? 'Tasks only — reporting not applicable' : 'Not rated — no assessable evidence',
    requiredDays, submittedDays, taskCount: assessedTasks.length, completedTasks, onTimeTasks, tasks, days,
    signIns: days.reduce((n, d) => n + d.signIns, 0), actions: days.reduce((n, d) => n + d.actions, 0), strengths, improvements, html: '', text: '',
  };
  report.text = reportText(report);
  report.html = reportHtml(report);
  return report;
}

function reportText(r: PersonalReport) {
  const work = r.days.flatMap(d => d.reports.map(p => `${d.date}\n` + ['work_completed', 'work_outcomes', 'work_blockers', 'work_next_steps'].map(k => `${k.replace(/_/g, ' ')}: ${String(p.data[k] ?? 'Not recorded')}`).join('\n')));
  return `${SITE_NAME}\nWEEKLY PERSONAL WORK REVIEW\n${r.staff.name} | ${r.staff.department || 'Unassigned'}\n${r.weekStart} to ${r.weekEnd}\n${r.provisional ? 'Week in progress — provisional' : 'Completed week — provisional assessment'}\nScore: ${r.score === null ? 'Not rated' : `${r.score}%`} | ${r.scoreScope}\nEvidence coverage: ${r.coverage}/100 possible weighting points\nProposed method: assigned-task completion 60%; daily-report consistency 40%. Unavailable categories are excluded and remaining weights normalized. Monday–Saturday reporting, excluding holidays, approved leave, suspension and pre-employment days. Open days are not penalized. The daily-report requirement started 2 December 2026. Task completion is staff-marked, not manager-verified quality.\n\nDAILY RECORD\n${r.days.map(d => `${d.date}: ${d.status}; sign-ins ${d.signIns}, recorded actions ${d.actions}`).join('\n')}\n\nASSIGNED TASKS\n${r.tasks.map(t => `${t.title} | Due ${t.due_date} | ${t.result}\nNote: ${t.completion_note || 'Not recorded'}`).join('\n\n') || 'No assigned tasks in this week'}\n\nSTAFF-REPORTED ACHIEVEMENTS, OUTCOMES, BLOCKERS & NEXT STEPS\n${work.join('\n\n') || 'No written reports recorded'}\n\nSTRENGTHS\n${r.strengths.join('\n')}\n\nNEXT WEEK / IMPROVEMENTS\n${r.improvements.join('\n')}\n\nRECORDED ACTIVITY (NOT SCORED)\n${r.signIns} sign-ins, ${r.actions} recorded actions. Sign-ins, clicks and page visits do not prove working hours, availability or work quality. Outlook, Teams and offline work are not measured.\nThis is a private evidence-based draft for management review, not a peer ranking, salary decision or disciplinary finding. Saved tasks reflect their status at generation; past edits cannot be reconstructed.\nGenerated ${r.asOf}\nOperations, ${SITE_NAME}\na member of YEDA COFFEE COMPANY LIMITED\nP.O Box 431420, Kasese, Uganda`;
}
function reportHtml(r: PersonalReport) {
  const list = (items: string[]) => `<ul>${items.map(item => `<li style="margin-bottom:8px">${esc(item)}</li>`).join('')}</ul>`;
  const section = (title: string, content: string) => `<section style="margin-top:26px"><h2 style="font-size:17px;color:#064e3b;border-bottom:1px solid #c9a84c;padding-bottom:9px">${title}</h2>${content}</section>`;
  const rows = r.days.map(d => `<tr><td>${esc(d.date)}</td><td>${esc(d.status)}</td><td>${d.signIns}</td><td>${d.actions}</td></tr>`).join('');
  const taskRows = r.tasks.map(t => `<tr><td><strong>${esc(t.title)}</strong><br><small>${esc(t.completion_note || 'No completion note')}</small></td><td>${esc(t.due_date)}</td><td>${esc(t.result)}</td></tr>`).join('');
  const work = r.days.flatMap(d => d.reports.map(p => `<div style="border-left:3px solid #c9a84c;padding-left:14px;margin:20px 0"><h3 style="font-size:14px">${esc(d.date)} · Staff-reported work</h3>${[['work_completed','Completed work'],['work_outcomes','Outcomes'],['work_blockers','Blockers'],['work_next_steps','Next steps']].map(([k, label]) => `<p style="white-space:pre-wrap;overflow-wrap:anywhere"><strong>${label}</strong><br>${esc(p.data[k!] ?? 'Not recorded')}</p>`).join('')}</div>`)).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Weekly review — ${esc(r.staff.name)}</title><style>body{margin:0;background:#f0f4f2;font:14px/1.6 Arial,sans-serif;color:#243d34}table{width:100%;border-collapse:collapse;font-size:12px}th{text-align:left;color:#064e3b;background:#edf4f0}td,th{padding:10px 8px;border-bottom:1px solid #dce6df;vertical-align:top;overflow-wrap:anywhere}small{color:#52685e}@media(max-width:480px){.body{padding:20px!important}.header{padding:22px!important}td,th{padding:7px 4px;font-size:11px}}</style></head><body><div style="max-width:720px;margin:auto;background:#fff">
  <header class="header" style="background:#064e3b;color:#fff;padding:30px;border-bottom:4px solid #c9a84c"><img src="${LOGO_URL}" alt="${SITE_NAME}" width="64" height="64" style="object-fit:contain;float:right;background:#fff;border-radius:4px"><p style="margin:0;font-size:19px;font-weight:bold">GREAT AGRO COFFEE</p><p style="margin:2px 0 22px;font-size:11px">a member of YEDA COFFEE COMPANY LIMITED</p><h1 style="font-size:27px;margin:0">Your weekly work review</h1><p style="margin:5px 0 0;color:#ecdca9">${esc(r.weekStart)} – ${esc(r.weekEnd)} · Africa/Kampala</p></header>
  <main class="body" style="padding:30px"><p style="margin-top:0">Dear <strong>${esc(r.staff.name)}</strong>,</p><p>Here is your personal summary of the work reported and tasks recorded this week in ${esc(r.staff.department || 'your department')}.</p>
  <div style="padding:22px 0;border-top:1px solid #dce6df;border-bottom:1px solid #dce6df"><div style="color:#52685e;font-size:12px;text-transform:uppercase">${r.provisional ? 'Week in progress · draft for review' : 'Draft for management review'}</div><div style="font-size:48px;font-weight:bold;color:#064e3b;line-height:1.3">${r.score === null ? 'Not rated' : `${r.score}%`}</div><strong>${esc(r.scoreScope)}</strong><p style="font-size:12px;margin:5px 0 0">Evidence coverage: ${r.coverage}/100 weighting points. This is a provisional recorded-completion score, not a verified measure of overall work quality.</p></div>
  ${section('01 · Score breakdown', `<table><thead><tr><th>Category</th><th>Recorded result</th><th>Proposed weight</th></tr></thead><tbody><tr><td>Assigned-task completion</td><td>${r.taskCount ? `${r.completedTasks}/${r.taskCount} completed` : 'Not assessable'}</td><td>60%</td></tr><tr><td>Daily-report consistency</td><td>${r.requiredDays ? `${r.submittedDays}/${r.requiredDays} days` : 'Not applicable'}</td><td>40%</td></tr></tbody></table><p style="font-size:12px">Unavailable categories are excluded, not awarded full marks; remaining weights are normalized to 100%. Completed tasks are staff-marked. ${r.onTimeTasks} assessed tasks were completed on time.</p>`)}
  ${section('02 · Strengths this week', list(r.strengths))}
  ${section('03 · Your daily record', `<table><thead><tr><th>Date</th><th>Reporting status</th><th>Sign-ins*</th><th>Actions*</th></tr></thead><tbody>${rows}</tbody></table><p style="font-size:11px">*Context only, excluded from scoring.</p>`)}
  ${section('04 · Assigned tasks and outcomes', taskRows ? `<table><thead><tr><th>Task / staff note</th><th>Due date</th><th>Result</th></tr></thead><tbody>${taskRows}</tbody></table>` : '<p>No assigned tasks were recorded for this week.</p>')}
  ${section('05 · Achievements, blockers and next steps', work || '<p>No written work reports were recorded.</p>')}
  ${section('06 · Priorities for next week', list(r.improvements))}
  ${section('Scoring and evidence notes', '<p style="font-size:12px">Monday–Saturday reporting excludes saved holidays, approved leave, suspension and days before employment. Open days are not penalized. Daily-report scoring starts on 2 December 2026. Task scoring counts assessable tasks due this week completed by the weekly cutoff; later completions do not improve that week.</p><p style="font-size:12px">Sign-ins and clicks do not prove hours worked, availability or work quality. Outlook, Teams and offline work are not measured. Saved task status is observed at generation; historical task edits cannot be reconstructed. There is no peer leaderboard, pay adjustment or disciplinary decision.</p>')}
  <p>Kind regards,<br><strong>Operations · Great Agro Coffee</strong></p></main><footer style="padding:20px 30px;background:#edf4f0;font-size:11px;color:#52685e">Confidential personal report · Management review required<br>Generated ${esc(new Date(r.asOf).toLocaleString('en-GB', { timeZone: 'Africa/Kampala' }))} EAT<br>P.O Box 431420, Kasese, Uganda</footer></div></body></html>`;
}