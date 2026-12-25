import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { apiFetch, ApiError } from "../../lib/api";
import { StatusNotice } from "../../components/StatusNotice";
import { useAuth } from "../../app/AuthContext";

interface InboxItemRow {
  id: string;
  receivedAt: string;
  channel: string;
  direction: string;
  summary: string;
  status: "NEW" | "CLAIMED" | "LOGGED" | "DUPLICATE";
  priority: "RED" | "AMBER" | "GREEN";
  claimedByDisplayName: string | null;
  version: number;
}
interface InboxList {
  items: InboxItemRow[];
  total: number;
}

const PRIORITY_TEXT: Record<InboxItemRow["priority"], string> = { RED: "Urgent", AMBER: "Standard", GREEN: "Low" };

export function InboxPage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["inbox"],
    queryFn: () => apiFetch<InboxList>("/inbox"),
  });

  const claim = useMutation({
    mutationFn: (id: string) => apiFetch(`/inbox/${id}/claim`, { method: "POST" }),
    onSuccess: () => {
      setNotice({ kind: "success", text: "Claimed. You can now log this interaction." });
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
      queryClient.invalidateQueries({ queryKey: ["home"] });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "ALREADY_CLAIMED") {
        setNotice({ kind: "error", text: "Another adviser claimed this item." });
      } else {
        setNotice({ kind: "error", text: "Could not claim this item." });
      }
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
  });

  if (isLoading) return <p>Loading inbox...</p>;
  if (error) return <p role="alert">Could not load the inbox.</p>;
  if (!data) return null;

  return (
    <div>
      <h1 className="text-2xl font-semibold text-navy mb-4">Omnichannel inbox</h1>
      {notice && (
        <div className="mb-4">
          <StatusNotice kind={notice.kind}>{notice.text}</StatusNotice>
        </div>
      )}
      {data.items.length === 0 ? (
        <p className="text-gray-600">No items in your team's inbox.</p>
      ) : (
        <table className="w-full bg-white border border-gray-200 rounded-lg overflow-hidden text-sm">
          <caption className="sr-only">Omnichannel inbox items for your team</caption>
          <thead className="bg-offwhite text-left">
            <tr>
              <th scope="col" className="p-3">
                Received
              </th>
              <th scope="col" className="p-3">
                Channel
              </th>
              <th scope="col" className="p-3">
                Summary
              </th>
              <th scope="col" className="p-3">
                Priority
              </th>
              <th scope="col" className="p-3">
                Status
              </th>
              <th scope="col" className="p-3">
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item) => (
              <tr key={item.id} className="border-t border-gray-100">
                <td className="p-3 whitespace-nowrap">{new Date(item.receivedAt).toLocaleString("en-GB")}</td>
                <td className="p-3">{item.channel}</td>
                <td className="p-3">{item.summary}</td>
                <td className="p-3">
                  <span aria-label={`Priority: ${PRIORITY_TEXT[item.priority]}`}>{PRIORITY_TEXT[item.priority]}</span>
                </td>
                <td className="p-3">{item.status}{item.claimedByDisplayName ? ` (${item.claimedByDisplayName})` : ""}</td>
                <td className="p-3">
                  {item.status === "NEW" && (
                    <button
                      type="button"
                      onClick={() => claim.mutate(item.id)}
                      disabled={claim.isPending}
                      className="bg-teal text-white px-3 py-1 rounded"
                    >
                      Claim
                    </button>
                  )}
                  {item.status === "CLAIMED" && item.claimedByDisplayName === me?.displayName && (
                    <button
                      type="button"
                      onClick={() => navigate("/interactions/new", { state: { inboxItemId: item.id } })}
                      className="bg-navy text-white px-3 py-1 rounded"
                    >
                      Log interaction
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
