import { API_SUFFIX } from "@/apis";
import { printOrderKeys } from "@/hooks/use-print-order";
import type { PrintOrderResponse } from "@/Schema/print-order.schema";
import { useQueuePages } from "./QueuePages";
export { QueueNotice } from "./QueuePages";

const printId = (item: PrintOrderResponse) => item.id;
export function useWorkQueue(kind: "dispatch" | "waiting" | "processing", search: string, enabled = true) {
  const url = kind === "dispatch" ? API_SUFFIX.PRINT_ORDER_DISPATCH_CANDIDATES : API_SUFFIX.PRINT_ORDERS;
  return useQueuePages([...printOrderKeys.all, "work-queue", kind], url, {
    search: search || undefined,
    status: kind === "waiting" ? "waiting" : undefined,
    tab: kind === "processing" ? "processing" : undefined,
  }, printId, enabled);
}
