// Contact us chat on the sign-in screens: the quick questions, and the rules for what a visitor may send.
// Pure: no network or database. The website and the phone app both read the questions from here (the phone
// through the API), so changing an answer changes it everywhere.

export interface QuickQuestion {
  id: string;
  question: string;
  answer: string;
}

export const QUICK_QUESTIONS: QuickQuestion[] = [
  {
    id: "password",
    question: "I forgot my password",
    answer:
      "On the sign-in screen choose Forgot your password and enter the email you sign in with. You get instructions by email or a code by text on the phone number saved on your staff record.",
  },
  {
    id: "code",
    question: "I am not getting my sign-in code",
    answer:
      "The code goes to the phone number saved on your staff record, so check that phone has network and wait a minute before asking for another. If your number has changed, chat with our team so an administrator can update it.",
  },
  {
    id: "account",
    question: "How do I get an account?",
    answer: "Accounts are for Great Agro Coffee staff and are created by an administrator. If you have joined the company and have no sign-in yet, chat with our team or ask your supervisor.",
  },
  {
    id: "prices",
    question: "What are today's coffee buying prices?",
    answer: "Today's buying prices are shown on the phone app's sign-in screen under View today's prices. For anything else about selling coffee to us, chat with our team.",
  },
  {
    id: "reach",
    question: "How else can I reach you?",
    answer: "Call +256 393 001 626 or write to operations@greatpearlcoffee.com. Our postal address is P.O Box 431420, Kasese, Uganda.",
  },
];

export const NAME_MAX = 80;
export const MESSAGE_MAX = 1000;
export const CHATS_PER_HOUR = 5;          // new conversations from one network address or one email
export const MESSAGES_PER_TEN_MINUTES = 20;
export const MESSAGES_PER_CHAT = 200;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const cleanName = (value: string) => value.replace(/\s+/g, " ").trim();
export const cleanEmail = (value: string) => value.trim().toLowerCase();
export const cleanMessage = (value: string) => value.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** What is wrong with a visitor's name and email, in words to show beside the form, or null. */
export function detailsProblem(name: string, email: string): string | null {
  const n = cleanName(name);
  if (n.length < 2) return "Enter your name.";
  if (n.length > NAME_MAX) return `Keep your name under ${NAME_MAX} characters.`;
  if (/https?:\/\/|www\./i.test(n)) return "Enter your name only.";
  const e = cleanEmail(email);
  if (!EMAIL.test(e) || e.length > 160) return "Enter an email address we can reply to.";
  return null;
}

export function messageProblem(text: string): string | null {
  const t = cleanMessage(text);
  if (!t) return "Write your message first.";
  if (t.length > MESSAGE_MAX) return `Keep your message under ${MESSAGE_MAX.toLocaleString("en-US")} characters.`;
  return null;
}

/** The first name only, for showing which team member replied. */
export const firstName = (name: string | null | undefined) => cleanName(name ?? "").split(" ")[0] || null;
