type Props = {
  label: string;
  name: string;
  type: "email" | "password";
  autoComplete: string;
  hint?: string;
  minLength?: number;
};

export function TextField({ label, name, hint, ...input }: Props) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        required
        aria-describedby={hint ? `${name}-hint` : undefined}
        className="w-full rounded-md border border-slate-400 bg-white px-3 py-2.5"
        {...input}
      />
      {hint && (
        <p id={`${name}-hint`} className="mt-1.5 text-sm text-slate-600">
          {hint}
        </p>
      )}
    </div>
  );
}
