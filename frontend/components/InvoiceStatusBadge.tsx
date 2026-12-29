import { isOverdue, type Invoice } from "@/lib/invoices";

const LABEL = { open: "Waiting", paid: "Paid", declined: "Declined", cancelled: "Cancelled" } as const;

export default function InvoiceStatusBadge({ invoice }: { invoice: Pick<Invoice, "status" | "dueDate"> }) {
  const late = isOverdue(invoice, new Date().toLocaleDateString("en-CA"));
  const tone = invoice.status === "paid" ? "text-pos" : late ? "text-neg" : invoice.status === "open" ? "text-accent" : "text-ink-mute";
  return <span className={`text-xs font-bold ${tone}`}>{late ? "Overdue" : LABEL[invoice.status]}</span>;
}
