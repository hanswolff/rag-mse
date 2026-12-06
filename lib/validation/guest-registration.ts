import { z } from "zod";

const guestEmailRegex =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
const guestNameRegex = /^[a-zA-ZäöüÄÖÜß \-'.]+$/;
const guestPhoneRegex = /^[0-9+() -]+$/;

export const GUEST_EMAIL_MAX_LENGTH = 254;

export const guestRegistrationFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name ist erforderlich")
    .max(100, "Name darf maximal 100 Zeichen lang sein")
    .regex(guestNameRegex, "Name enthält ungültige Zeichen"),
  email: z
    .string()
    .trim()
    .min(1, "E-Mail ist erforderlich")
    .max(GUEST_EMAIL_MAX_LENGTH, `E-Mail darf maximal ${GUEST_EMAIL_MAX_LENGTH} Zeichen lang sein`)
    .regex(guestEmailRegex, "Bitte geben Sie eine gültige E-Mail-Adresse ein"),
  phone: z
    .string()
    .trim()
    .max(30, "Telefonnummer darf maximal 30 Zeichen lang sein")
    .refine((value) => value === "" || guestPhoneRegex.test(value), "Telefonnummer enthält ungültige Zeichen"),
});

export type GuestRegistrationFormData = z.input<typeof guestRegistrationFormSchema>;
