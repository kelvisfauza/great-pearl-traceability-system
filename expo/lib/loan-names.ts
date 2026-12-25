const TYPES: Record<string, string> = { quick: "Quick loan", long_term: "Long-term loan", pure_salary: "Salary loan", business: "Business loan" };

/** A loan type as people say it. */
export const loanTypeName = (type: string) => TYPES[type] ?? "Loan";
