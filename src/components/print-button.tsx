"use client";

import { Printer } from "lucide-react";
import { button } from "./ui";

export const PrintButton = () => <button type="button" onClick={() => window.print()} className={button("secondary")}><Printer className="size-4" aria-hidden />Print or save as PDF</button>;
