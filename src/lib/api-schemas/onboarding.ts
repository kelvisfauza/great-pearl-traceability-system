import { z } from "zod/v4";

const Field = z.object({ key: z.string(), label: z.string(), required: z.boolean(), kind: z.string(), options: z.array(z.string()).optional(), hint: z.string().optional() });
const Section = z.object({ title: z.string(), note: z.string().optional(), fields: z.array(Field) });
const Lesson = z.object({ id: z.string(), title: z.string(), steps: z.array(z.string()), screen: z.string().nullable(), page: z.string().nullable(), done: z.boolean() });
const Details = z.record(z.string(), z.string());

export const MyOnboardingOutput = z.object({
  // none: nothing is asked of this person. required / sent_back: fill in the form. submitted: waiting. approved: done.
  state: z.string(),
  note: z.string().nullable(),
  sections: z.array(Section),
  details: Details,
  lessons: z.array(Lesson),
  trainingDone: z.boolean(),
});
export const SubmitOnboardingInput = z.object({ details: z.record(z.string(), z.string().max(400)) });
export const OnboardingStepOutput = z.object({ ok: z.boolean(), message: z.string() });
export const LessonInput = z.object({ id: z.string().max(60) });

const Review = z.object({
  employeeId: z.string(),
  name: z.string(),
  email: z.string(),
  position: z.string().nullable(),
  department: z.string().nullable(),
  status: z.string(),
  submittedAt: z.iso.datetime({ offset: true }).nullable(),
  reviewedBy: z.string().nullable(),
  note: z.string().nullable(),
  // The answers grouped as the person saw them.
  answers: z.array(z.object({ title: z.string(), rows: z.array(z.object({ label: z.string(), value: z.string() })) })),
});
export const OnboardingReviewsOutput = z.object({ waiting: z.array(Review), notSent: z.array(Review), decided: z.array(Review) });
export const DecideOnboardingInput = z.object({ employeeId: z.string().uuid(), approve: z.boolean(), note: z.string().max(400).optional() });

export const HrDeskOutput = z.object({
  canCreateUsers: z.boolean(),
  canReview: z.boolean(),
  departments: z.array(z.string()),
  waitingReviews: z.number().nullable(),
  waitingResets: z.number().nullable(),
  applicants: z.array(
    z.object({ id: z.string(), name: z.string(), refCode: z.string(), job: z.string(), status: z.string(), email: z.string().nullable(), phone: z.string().nullable(), credentialsCreated: z.boolean(), hasAccount: z.boolean().optional(), canResend: z.boolean().optional() }),
  ),
});
export const CreateStaffInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().min(5).max(200),
  phone: z.string().trim().max(20),
  position: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(80),
  // Left out: the system makes one.
  password: z.string().max(72).optional(),
});
export const ApplicantCredentialsInput = z.object({ applicationId: z.string().uuid(), department: z.string().trim().min(2).max(80) });
export const ResendCredentialsInput = z.object({ applicationId: z.string().uuid() });
export const CreateStaffOutput = z.object({ ok: z.boolean(), message: z.string() });
