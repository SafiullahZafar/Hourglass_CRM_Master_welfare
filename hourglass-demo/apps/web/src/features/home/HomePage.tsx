import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { apiFetch } from "../../lib/api";
import { useAuth } from "../../app/AuthContext";

interface Widget {
  key: string;
  label: string;
  count: number;
  filterToken: string | null;
  updatedAt: string;
}
interface HomeData {
  greeting: string;
  roleCode: string;
  widgets: Widget[];
}

export function HomePage() {
  const { me } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ["home"],
    queryFn: () => apiFetch<HomeData>("/home"),
  });

  if (isLoading) return <p>Loading...</p>;
  if (error) return <p role="alert">Could not load My day.</p>;
  if (!data) return null;

  return (
    <div>
      <h1 className="text-2xl font-semibold text-navy mb-1">My day</h1>
      <p className="text-gray-600 mb-6">{data.greeting}</p>

      {data.widgets.length === 0 ? (
        <p className="text-gray-600">No widgets for your role in this build yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.widgets.map((w) => (
            <div key={w.key} className="bg-white border border-gray-200 rounded-lg p-4">
              <p className="text-sm text-gray-600">{w.label}</p>
              <p className="text-3xl font-semibold text-navy">{w.count}</p>
            </div>
          ))}
        </div>
      )}

      {(me?.roleCode === "H" || me?.roleCode === "L") && (
        <div className="mt-8 flex gap-3">
          <Link to="/inbox" className="bg-white border border-teal text-teal rounded px-4 py-2">
            Open omnichannel inbox
          </Link>
          <Link to="/interactions/new" className="bg-teal text-white rounded px-4 py-2">
            Log interaction
          </Link>
        </div>
      )}
    </div>
  );
}
