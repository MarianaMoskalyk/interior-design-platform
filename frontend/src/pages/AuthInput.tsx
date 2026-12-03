import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { IconButton } from "../ui";

interface InputProps {
  label: string;
  type: "text" | "email" | "password";
  autoComplete: string;
  maxLength: number;
  value: string;
  error?: string;
  hint?: string;
  onChange: (value: string) => void;
}

export default function AuthInput({ label, type, error, hint, onChange, ...rest }: InputProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="block mb-1.5 text-[13px] font-medium">
        {label}
      </label>
      <div
        className={`h-11 flex items-center rounded-control border bg-surface focus-within:border-accent ${
          error ? "border-danger" : "border-line"
        }`}
      >
        <input
          id={id}
          {...rest}
          type={secret && shown ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 min-w-0 h-full px-3 bg-transparent text-[14px] outline-none"
        />
        {secret && (
          <IconButton
            label={shown ? "Сховати пароль" : "Показати пароль"}
            onClick={() => setShown((v) => !v)}
          >
            {shown ? <EyeOff size={17} /> : <Eye size={17} />}
          </IconButton>
        )}
      </div>
      {note && (
        <p
          id={`${id}-note`}
          className={`mt-1 text-[12px] ${error ? "text-danger" : "text-ink-2"}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}
