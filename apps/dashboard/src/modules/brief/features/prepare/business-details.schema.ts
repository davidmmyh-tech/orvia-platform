/**
 * The business details form's rules (docs/features/business-details.md). They mirror the API's
 * `readDetails` (`business-details-rules.ts`), read here with the same shared functions
 * (`businessPhoneOf`, `phoneOf`, `readAddress`, `mapsLinkOf`, the week-hours helpers) so the person sees a problem
 * before sending; the API still checks. Pure.
 */
import { BUSINESS_BOUNDS, businessPhoneOf, mapsLinkOf, OTHER_AREA, phoneOf, readAddress } from "@orvistra/templates";
import { type DayKey, dayProblem, type Span, SPANS_PER_DAY, WEEK, type WeekDays } from "@orvistra/ui/lib/week-hours";
import { z } from "zod";
import type { BusinessDetails, BusinessDetailsBody } from "../../shared/brief.service";

/** The address as the form holds it: the places as keys, the rest as typed. All empty: no address. */
const addressSchema = z.object({ governorate: z.string(), area: z.string(), areaText: z.string(), city: z.string(), line: z.string() });
export type DetailsAddress = z.infer<typeof addressSchema>;
const NO_ADDRESS: DetailsAddress = { governorate: "", area: "", areaText: "", city: "", line: "" };
const NO_WEEK: WeekDays = { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] };

export type DetailsValues = { phone: string; whatsapp: string; email: string; address: DetailsAddress; landmark: string; mapsLink: string; showAddress: boolean; hours: { days: WeekDays } };

/** Whether anything of an address was typed: an address is whole or not there. */
export const hasAddress = (values: Pick<DetailsValues, "address" | "landmark" | "mapsLink">): boolean => [values.address.governorate, values.address.area, values.address.areaText, values.address.line, values.landmark, values.mapsLink].some((typed) => typed.trim() !== "");

const ADDRESS_PROBLEMS: Record<string, string> = { required: "validation.required", too_long: "validation.tooLong" };
const number = (read: typeof phoneOf, country: string, error: string) => z.string().refine((typed) => typed.trim() === "" || read(country, typed) !== null, { error });

export const detailsSchema = (country: string) =>
  z
    .object({
      phone: number(businessPhoneOf, country, "brief.details.phone.invalid"),
      whatsapp: number(phoneOf, country, "brief.details.whatsapp.invalid"),
      email: z.string().trim().max(BUSINESS_BOUNDS.email, { error: "validation.tooLong" }).refine((typed) => typed === "" || z.email().safeParse(typed).success, { error: "validation.email" }),
      address: addressSchema,
      landmark: z.string().trim().max(BUSINESS_BOUNDS.landmark, { error: "validation.tooLong" }),
      mapsLink: z.string().refine((typed) => typed.trim() === "" || mapsLinkOf(typed) !== null, { error: "brief.details.mapsLink.invalid" }),
      showAddress: z.boolean(),
      hours: z.object({
        days: z.object(
          Object.fromEntries(
            WEEK.map((day) => [
              day,
              z
                .array(z.object({ from: z.string(), to: z.string() }))
                .max(SPANS_PER_DAY)
                .superRefine((spans, ctx) => {
                  const problem = dayProblem(spans);
                  if (problem) ctx.addIssue({ code: "custom", message: `ui.hours.error.${problem}` });
                }),
            ]),
          ) as unknown as Record<DayKey, z.ZodType<Span[]>>,
        ),
      }),
    })
    .superRefine((values, ctx) => {
      if (!hasAddress(values)) {
        if (values.showAddress) ctx.addIssue({ code: "custom", path: ["showAddress"], message: "brief.details.showAddress.needsAddress" });
        return;
      }
      const { governorate, area, areaText, line } = values.address;
      const read = readAddress(country, Object.fromEntries(Object.entries({ governorate, area, areaText, line }).filter(([, typed]) => typed.trim() !== "")));
      if ("problems" in read) for (const problem of read.problems) ctx.addIssue({ code: "custom", path: ["address", problem.field], message: ADDRESS_PROBLEMS[problem.problem] ?? "validation.pickOne" });
    });

/** The form as it opens on what is saved. */
export function detailsValues(saved: BusinessDetails | undefined): DetailsValues {
  const address = saved?.address ?? null;
  return {
    phone: saved?.phone ?? "",
    whatsapp: saved?.whatsapp ?? "",
    email: saved?.email ?? "",
    address: address ? { governorate: address.governorate, area: address.area, areaText: address.area === OTHER_AREA ? (address.areaText ?? "") : "", city: "", line: address.street } : NO_ADDRESS,
    landmark: address?.landmark ?? "",
    mapsLink: address?.mapsLink ?? "",
    showAddress: saved?.showAddress ?? false,
    hours: { days: { ...NO_WEEK, ...((saved?.hours?.days ?? {}) as Partial<WeekDays>) } },
  };
}

/** What the API takes: the details whole, an empty value as none. */
export function toDetailsBody(values: DetailsValues): BusinessDetailsBody {
  const typed = (text: string) => text.trim() || null;
  const { governorate, area, areaText, line } = values.address;
  return {
    phone: typed(values.phone),
    whatsapp: typed(values.whatsapp),
    email: typed(values.email),
    address: hasAddress(values) ? { governorate, area, areaText: area === OTHER_AREA ? typed(areaText) : null, street: line.trim(), landmark: typed(values.landmark), mapsLink: typed(values.mapsLink) } : null,
    hours: Object.values(values.hours.days).some((spans) => spans.length > 0) ? values.hours : null,
    showAddress: values.showAddress,
  };
}
