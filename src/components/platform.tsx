import { Eye } from "lucide-react";
import { openBusiness } from "@/server/platform/actions";
import { ActionForm } from "./form";

/** Opens a business or demo for the super admin to look at. */
export const OpenButton = ({ id, name }: { id: string; name: string }) => (
  <ActionForm action={openBusiness} small className="" submitLabel={<><Eye className="size-4" aria-hidden />Open<span className="sr-only"> {name}</span></>}><input type="hidden" name="id" value={id} /></ActionForm>
);
