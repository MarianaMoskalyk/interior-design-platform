// Тексти й медіа головної сторінки: щоб змінити фото чи відео, досить цього файлу.
import { Box, Calculator, Footprints, ListChecks, Palette, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import livingRoom from "../assets/landing/living-room.webp";
import plan2d from "../assets/landing/plan-2d.webp";
import room3d from "../assets/landing/room-3d.webp";

/** Фонове фото hero; заміна — інший файл у src/assets/landing. */
export const HERO_PHOTO = { src: livingRoom, width: 1672, height: 941 };

/** 2D-план і 3D-вигляд шаблону «Двокімнатна квартира», зняті з редактора. */
export const PREVIEW = {
  plan: { src: plan2d, width: 888, height: 900, alt: "2D-план двокімнатної квартири з меблями: кухня, вітальня, спальня, передпокій і санвузол" },
  room: { src: room3d, width: 960, height: 680, alt: "Та сама квартира в 3D: стіни, двері, вікна й меблі" },
};

/** Відео для «Дивитись відео»: покладіть файл у frontend/public/media/demo.mp4. */
export const DEMO_VIDEO = `${import.meta.env.BASE_URL}media/demo.mp4`;

export type SectionId = "top" | "features" | "about" | "templates" | "pricing" | "contacts";

export const NAV: { id: SectionId; label: string }[] = [
  { id: "top", label: "Головна" },
  { id: "features", label: "Можливості" },
  { id: "about", label: "Про нас" },
  { id: "templates", label: "Шаблони" },
  { id: "pricing", label: "Тарифи" },
  { id: "contacts", label: "Контакти" },
];

export const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Box, title: "3D Планування", text: "Візуалізуйте свій простір у 3D" },
  { icon: Palette, title: "Матеріали", text: "Обирайте оздоблення і кольори" },
  { icon: Calculator, title: "Кошторис", text: "Отримайте детальний розрахунок" },
  { icon: ListChecks, title: "Етапи ремонту", text: "Плануйте кожен етап" },
  { icon: Footprints, title: "3D-тур", text: "Прогуляйтесь по проєкту" },
  { icon: Sparkles, title: "AI Поради", text: "Отримайте розумні рекомендації" },
];
