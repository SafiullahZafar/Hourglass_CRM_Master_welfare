import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch, ApiError } from "../../lib/api";
import { StatusNotice } from "../../components/StatusNotice";
import type { ChannelSchema, DirectionSchema, EnquiryTypeSchema } from "@hourglass/contracts";
import { z } from "zod";

type Channel = z.infer<typeof ChannelSchema>;
type Direction = z.infer<typeof DirectionSchema>;
type EnquiryType = z.infer<typeof EnquiryTypeSchema>;

interface DraftResponse {
  id: string;
  version: number;
}

interface FormState {
  receivedAt: string;
  channel: Channel;
  direction: Direction;
  withinRemit: boolean;
  outsideRemitReason: string;
  enquiryType: EnquiryType;
  domesticAbuse: "YES" | "NO" | "UNKNOWN";
  anonymous: boolean;
  summary: string;
  advice: string;
}

const initialState: FormState = {
  receivedAt: new Date().toISOString().slice(0, 16),
  channel: "PHONE",
  direction: "INBOUND",
  withinRemit: true,
  outsideRemitReason: "",
  enquiryType: "GENERAL",
  domesticAbuse: "UNKNOWN",
  anonymous: true,
  summary: "",
  advice: "",
};

export function LogInteractionPage() {
  const navigate = useNavigate();
  const location = useLocation() as { state?: { inboxItemId?: string } };
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(initialState);
  const [draft, setDraft] = useState<DraftResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ interactionId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const idempotencyKey = useRef(crypto.randomUUID());

  useEffect(() => {
    apiFetch<DraftResponse>("/interaction-drafts", {
      method: "POST",
      body: JSON.stringify({ inboxItemId: location.state?.inboxItemId }),
    })
      .then(setDraft)
      .catch(() => setError("Could not start a new draft."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveStep() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const patched = await apiFetch<DraftResponse>(`/interaction-drafts/${draft.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          state: {
            receivedAt: new Date(form.receivedAt).toISOString(),
            channel: form.channel,
            direction: form.direction,
            withinRemit: form.withinRemit,
            outsideRemitReason: form.withinRemit ? undefined : form.outsideRemitReason,
            enquiryType: form.enquiryType,
            domesticAbuse: form.domesticAbuse,
            anonymous: form.anonymous,
          },
        }),
      });
      setDraft(patched);
      setStep((s) => s + 1);
    } catch {
      setError("Could not save this step. Your answers were kept on screen.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ interactionId: string; caseId: string | null }>(`/interaction-drafts/${draft.id}/submit`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey.current },
        body: JSON.stringify({
          expectedVersion: draft.version,
          channel: form.channel,
          direction: form.direction,
          receivedAt: new Date(form.receivedAt).toISOString(),
          withinRemit: form.withinRemit,
          outsideRemitReason: form.withinRemit ? undefined : form.outsideRemitReason,
          enquiryType: form.enquiryType,
          domesticAbuse: form.domesticAbuse,
          anonymous: form.anonymous,
          summary: form.summary,
          advice: form.advice || undefined,
          disposition: "INTERACTION_ONLY",
          personId: null,
          caseId: null,
          caseworkRequired: false,
          adultSafeguardingReferral: false,
        }),
      });
      setSuccess(result);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError("Some answers are missing or invalid. Please review and try again.");
      } else if (err instanceof ApiError && err.status === 409) {
        setError(err.message);
      } else {
        setError("Could not save this interaction.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (success) {
    return (
      <div className="max-w-xl">
        <StatusNotice kind="success">Interaction saved. No case was created.</StatusNotice>
        <div className="mt-4 flex gap-3">
          <button type="button" className="bg-teal text-white px-4 py-2 rounded" onClick={() => navigate("/home")}>
            Back to My day
          </button>
          <button
            type="button"
            className="border border-teal text-teal px-4 py-2 rounded"
            onClick={() => {
              setSuccess(null);
              setForm(initialState);
              setStep(1);
              idempotencyKey.current = crypto.randomUUID();
              apiFetch<DraftResponse>("/interaction-drafts", { method: "POST", body: JSON.stringify({}) }).then(setDraft);
            }}
          >
            Log next interaction
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold text-navy mb-1">Log interaction</h1>
      <p className="text-sm text-gray-500 mb-4" aria-live="polite">
        Step {step} of 3
      </p>
      <p className="text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded px-2 py-1 mb-4">
        This build supports the advice-only path (no case or person created). Linking to an existing case or creating a
        new one is planned for increment 2 -- see docs/build-status.md.
      </p>

      {error && (
        <div className="mb-4">
          <StatusNotice kind="error">{error}</StatusNotice>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4 bg-white border border-gray-200 rounded-lg p-4">
          <div>
            <label htmlFor="receivedAt" className="block text-sm font-medium">
              Received at (required)
            </label>
            <input
              id="receivedAt"
              type="datetime-local"
              required
              value={form.receivedAt}
              onChange={(e) => setForm({ ...form, receivedAt: e.target.value })}
              className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5"
            />
          </div>
          <div>
            <label htmlFor="channel" className="block text-sm font-medium">
              Channel (required)
            </label>
            <select id="channel" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as Channel })} className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5">
              <option value="PHONE">Telephone</option>
              <option value="EMAIL">Email</option>
              <option value="SMS">SMS</option>
              <option value="INSTANT_MESSAGE">Instant message</option>
              <option value="CHATBOT">Chatbot</option>
              <option value="LETTER">Letter</option>
              <option value="KNOWLEDGE_BANK">Knowledge Bank</option>
              <option value="EXTERNAL_REFERRAL">External referral</option>
            </select>
          </div>
          <fieldset>
            <legend className="block text-sm font-medium">Direction (required)</legend>
            <label className="mr-4">
              <input type="radio" name="direction" checked={form.direction === "INBOUND"} onChange={() => setForm({ ...form, direction: "INBOUND" })} /> Inbound
            </label>
            <label>
              <input type="radio" name="direction" checked={form.direction === "OUTBOUND"} onChange={() => setForm({ ...form, direction: "OUTBOUND" })} /> Outbound
            </label>
          </fieldset>
          <fieldset>
            <legend className="block text-sm font-medium">Is this within remit? (required)</legend>
            <label className="mr-4">
              <input type="radio" checked={form.withinRemit} onChange={() => setForm({ ...form, withinRemit: true })} /> Yes
            </label>
            <label>
              <input type="radio" checked={!form.withinRemit} onChange={() => setForm({ ...form, withinRemit: false })} /> No
            </label>
          </fieldset>
          {!form.withinRemit && (
            <div>
              <label htmlFor="outsideRemitReason" className="block text-sm font-medium">
                Reason (required when outside remit)
              </label>
              <input id="outsideRemitReason" value={form.outsideRemitReason} onChange={(e) => setForm({ ...form, outsideRemitReason: e.target.value })} className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5" />
            </div>
          )}
          <fieldset>
            <legend className="block text-sm font-medium">Is this domestic abuse? (required)</legend>
            {(["YES", "NO", "UNKNOWN"] as const).map((v) => (
              <label key={v} className="mr-4">
                <input type="radio" checked={form.domesticAbuse === v} onChange={() => setForm({ ...form, domesticAbuse: v })} /> {v === "YES" ? "Yes" : v === "NO" ? "No" : "Unknown"}
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor="enquiryType" className="block text-sm font-medium">
              Enquiry type (required)
            </label>
            <select id="enquiryType" value={form.enquiryType} onChange={(e) => setForm({ ...form, enquiryType: e.target.value as EnquiryType })} className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5">
              <option value="GENERAL">General enquiry</option>
              <option value="ABUSE_CONCERN">Reported abuse concern</option>
              <option value="SIGNPOSTING">Signposting</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.anonymous} onChange={(e) => setForm({ ...form, anonymous: e.target.checked })} />
            Anonymous caller (no identity questions needed)
          </label>
          <div className="flex justify-end">
            <button type="button" disabled={busy || !draft} onClick={saveStep} className="bg-teal text-white px-4 py-2 rounded disabled:opacity-50">
              Next
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 bg-white border border-gray-200 rounded-lg p-4">
          <h2 className="font-medium">Advice and summary</h2>
          <div>
            <label htmlFor="summary" className="block text-sm font-medium">
              Summary (required, 1-2000 characters)
            </label>
            <textarea id="summary" required maxLength={2000} rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5" />
          </div>
          <div>
            <label htmlFor="advice" className="block text-sm font-medium">
              Advice given
            </label>
            <textarea id="advice" maxLength={2000} rows={3} value={form.advice} onChange={(e) => setForm({ ...form, advice: e.target.value })} className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5" />
          </div>
          <div className="flex justify-between">
            <button type="button" onClick={() => setStep(1)} className="border border-gray-300 px-4 py-2 rounded">
              Back
            </button>
            <button type="button" onClick={() => setStep(3)} disabled={!form.summary.trim()} className="bg-teal text-white px-4 py-2 rounded disabled:opacity-50">
              Review
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 bg-white border border-gray-200 rounded-lg p-4">
          <h2 className="font-medium">Review and save</h2>
          <dl className="text-sm grid grid-cols-2 gap-y-1">
            <dt className="text-gray-500">Channel</dt>
            <dd>{form.channel}</dd>
            <dt className="text-gray-500">Direction</dt>
            <dd>{form.direction}</dd>
            <dt className="text-gray-500">Domestic abuse</dt>
            <dd>{form.domesticAbuse}</dd>
            <dt className="text-gray-500">Anonymous</dt>
            <dd>{form.anonymous ? "Yes" : "No"}</dd>
            <dt className="text-gray-500">Disposition</dt>
            <dd>Interaction only (no case created)</dd>
          </dl>
          <p className="text-sm whitespace-pre-wrap">{form.summary}</p>
          <div className="flex justify-between">
            <button type="button" onClick={() => setStep(2)} className="border border-gray-300 px-4 py-2 rounded">
              Back
            </button>
            <button type="button" onClick={submit} disabled={busy} className="bg-navy text-white px-4 py-2 rounded disabled:opacity-50">
              Save interaction
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
