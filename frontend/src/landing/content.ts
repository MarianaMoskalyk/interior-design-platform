// Тексти й медіа головної сторінки: щоб змінити фото чи відео, досить цього файлу.
import {
  Box,
  Calculator,
  Footprints,
  ListChecks,
  Palette,
  PencilRuler,
  Sofa,
  Sparkles,
} from "lucide-react";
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

export type SectionId = "top" | "features" | "about" | "templates";

export const NAV: { id: SectionId; label: string }[] = [
  { id: "top", label: "Головна" },
  { id: "features", label: "Можливості" },
  { id: "about", label: "Про нас" },
  { id: "templates", label: "Шаблони" },
];

export const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Box, title: "3D Планування", text: "Візуалізуйте свій простір у 3D" },
  { icon: Palette, title: "Матеріали", text: "Обирайте оздоблення і кольори" },
  { icon: Calculator, title: "Кошторис", text: "Отримайте детальний розрахунок" },
  { icon: ListChecks, title: "Етапи ремонту", text: "Плануйте кожен етап" },
  { icon: Footprints, title: "3D-тур", text: "Прогуляйтесь по проєкту" },
  { icon: Sparkles, title: "AI Поради", text: "Отримайте розумні рекомендації" },
];

/** «Як це працює»: чотири кроки від креслення до графіка ремонту. */
export const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: PencilRuler,
    title: "Накресліть кімнати",
    text: "Почніть із шаблону або порожньої кімнати. Змініть стіни, додайте двері та вікна.",
  },
  {
    icon: Sofa,
    title: "Розставте меблі",
    text: "Перетягуйте предмети на плані або в 3D. Редактор підкаже, якщо щось заважає.",
  },
  {
    icon: Palette,
    title: "Виберіть матеріали",
    text: "Фарба, шпалери, плитка, ламінат: колір і ціна видно одразу на моделі.",
  },
  {
    icon: ListChecks,
    title: "Отримайте кошторис і графік",
    text: "Площа, кількість і вартість матеріалів, а також етапи ремонту з датами.",
  },
];

/** Що показує демо-відео. */
export const DEMO_POINTS = [
  "Креслення квартири з шаблону",
  "Розстановка меблів у 2D та 3D",
  "Кошторис і графік ремонту",
];

/**
 * Відгуки. Зараз це приклади — замініть їх відгуками справжніх користувачів
 * (ім’я, хто вони, текст); кількість карток може бути будь-якою.
 */
export const REVIEWS: { name: string; role: string; text: string }[] = [
  {
    name: "Олена",
    role: "ремонт двокімнатної квартири",
    text: "Нарешті побачила, як стане диван, ще до покупки. А кошторис допоміг не переплатити за ламінат.",
  },
  {
    name: "Андрій",
    role: "майстер з оздоблення",
    text: "Показую клієнтам план у 3D і відразу кажу, скільки потрібно матеріалів. Графік етапів економить час на узгодження.",
  },
  {
    name: "Ірина",
    role: "студентка-дизайнерка",
    text: "Зручно пробувати різні кольори стін і підлоги: зміни видно одразу, а ціни рахуються самі.",
  },
];
