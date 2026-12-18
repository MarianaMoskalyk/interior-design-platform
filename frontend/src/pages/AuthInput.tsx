import { useId, useState } from "react";
import type { ReactNode } from "react";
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
  /** Зі значком підпис стоїть усередині поля, як на сторінці входу. */
  icon?: ReactNode;
  onChange: (value: string) => void;
}

export default function AuthInput({ label, type, error, hint, icon, onChange, ...rest }: InputProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className={icon ? "sr-only" : "block mb-1.5 text-[13px] font-medium"}>
        {label}
      </label>
      <div
        className={`h-11 flex items-center border focus-within:border-accent ${
          icon ? "pr-1 rounded-[14px] bg-white/60" : "rounded-control bg-surface"
        } ${error ? "border-danger" : icon ? "border-lp-line" : "border-line"}`}
      >
        {icon && (
          <span aria-hidden className="pl-3.5 text-lp-text">
            {icon}
          </span>
        )}
        <input
          id={id}
          {...rest}
          placeholder={icon ? label : undefined}
          type={secret && shown ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className={`flex-1 min-w-0 h-full bg-transparent text-[14px] outline-none ${
            icon ? "px-4 placeholder:text-lp-text/75" : "px-3"
          }`}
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
