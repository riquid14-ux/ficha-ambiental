import { createTRPCReact } from "@trpc/react-query";
import type { WasteTreatmentRouter } from "../../../../server/waste-treatment-router";

/** Uses the default shared tRPC context/provider and existing private transport.
 * The parent must mount the matching procedures at wasteEgars before enabling the editor.
 */
export const wasteTreatmentTrpc = createTRPCReact<WasteTreatmentRouter>();
