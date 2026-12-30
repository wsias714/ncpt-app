// The new-client form. Its row goes to the `New Clients` tab in Julie's Sheet; the script there (Clients.gs) makes the
// folder, the code and the client-sheet row, then clears the personal cells. Nothing here is kept or logged by the app.
export const NEW_CLIENT_TAB = "New Clients";

export interface NewClient {
  first: string; last: string; stage: "Client" | "Prospect"; billing: "Per visit" | "Monthly";
  price: string; per: "Hour" | "Visit"; invoiceBy: "Hand" | "Email"; email: string; phone: string; address: string;
}
export const BLANK_CLIENT: NewClient = { first: "", last: "", stage: "Client", billing: "Per visit", price: "", per: "Hour", invoiceBy: "Hand", email: "", phone: "", address: "" };

/** Why the form cannot be saved yet, or "". A prospect needs only a name. */
export function newClientProblem(c: NewClient): string {
  if (!c.first.trim() || !c.last.trim()) return "Enter the first and last name.";
  const price = Number(c.price);
  if (c.price.trim() ? !(price > 0 && price < 10000) : c.stage === "Client") return "Enter the price.";
  if (c.email.trim() ? !/^\S+@\S+\.\S+$/.test(c.email.trim()) : c.invoiceBy === "Email") return "Enter an email address.";
  if (c.stage === "Client" && !c.address.trim()) return "Enter the home address.";
  return "";
}

export const newClientRow = (c: NewClient, who: string, now: Date): string[] =>
  [c.first.trim(), c.last.trim(), c.stage, c.billing, c.price.trim(), c.per, c.invoiceBy, c.email.trim(), c.phone.trim(), c.address.trim(), who, now.toISOString()];
