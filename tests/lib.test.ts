import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { certificateShapes, defaultLayout, layoutSchema, PAGE, sampleValues } from "@/features/certificates/layout";
import { certificatePdf } from "@/features/certificates/pdf";
import { emailContent } from "@/features/emails/content";
import { calendarFile } from "@/lib/calendar";
import { toCsv } from "@/lib/csv";
import { formatDateTime, fromLocalInput, toLocalInput } from "@/lib/time";

describe("time zones", () => {
  it("converts both ways", () => {
    expect(fromLocalInput("2026-12-29T18:30", "Asia/Kolkata")?.toISOString()).toBe("2026-12-29T13:00:00.000Z");
    expect(toLocalInput("2026-12-29T13:00:00Z", "Asia/Kolkata")).toBe("2026-12-29T18:30");
    expect(fromLocalInput("2026-07-01T09:00", "America/New_York")?.toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(fromLocalInput("2026-03-08T03:30", "America/New_York")?.toISOString()).toBe("2026-03-08T07:30:00.000Z");
    expect(fromLocalInput("nonsense", "UTC")).toBeNull();
  });
});

describe("local times", () => {
  const iso = "2027-01-01T04:00:00Z";
  it("uses Indian format in India and local names elsewhere", () => {
    expect(formatDateTime(iso, "Asia/Kolkata", "en-US")).toMatch(/^Fri, 1 Jan,? 2027, 9:30.am IST$/);
    expect(formatDateTime(iso, "Asia/Calcutta")).toContain("IST");
    expect(formatDateTime(iso, "America/New_York", "en-US")).toMatch(/Dec 31.*11:00.PM EST$/);
    expect(formatDateTime(iso, "Asia/Dubai", "ar-AE")).toMatch(/^Fri, 1 Jan.*8:00.am GST$/);
  });
  it("puts each person's local time in their email", () => {
    const data = { name: "A", title: "T", slug: "t", scheduleId: "i", startsAt: iso };
    expect(emailContent("registered", { ...data, timeZone: "America/New_York" }).text).toMatch(/11:00.pm EST/i);
  });
});

describe("certificates", () => {
  const measure = (text: string, size: number) => text.length * size * 0.6;
  it("shrinks long names to fit", () => {
    const shapes = certificateShapes(defaultLayout, { ...sampleValues, name: "A".repeat(100) }, measure);
    const name = shapes.find((s) => s.kind === "text" && s.text.startsWith("AAAA"));
    expect(name?.kind === "text" && measure(name.text, name.size)).toBeLessThanOrEqual(PAGE.width - 130 + 0.01);
  });
  it("accepts the default design and rejects unsafe file paths", () => {
    expect(layoutSchema.safeParse(defaultLayout).success).toBe(true);
    expect(layoutSchema.safeParse({ ...defaultLayout, logoPath: "../secret.png" }).success).toBe(false);
  });
  it("produces a one-page PDF for every design, including accented names", async () => {
    for (const design of ["classic", "band", "plain"] as const) {
      const bytes = await certificatePdf({ ...defaultLayout, design }, { ...sampleValues, name: "Zoë Łukasz Nguyễn" },
        "https://example.test/verify/X", async () => new Uint8Array());
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBe(1);
    }
  });
});

describe("exports and emails", () => {
  it("neutralises spreadsheet formulas", () => {
    expect(toCsv([["=1+1", 'say "hi"', null]])).toBe('\ufeff"\'=1+1","say ""hi""",""');
  });
  it("never puts a Zoom link in emails or calendar files, and escapes HTML", () => {
    const data = { name: "<b>Ann</b>", title: "A & B", slug: "a-b", scheduleId: "id1", startsAt: "2026-12-29T13:00:00Z" };
    const mail = emailContent("registered", data);
    expect(mail.html).toContain("&lt;b&gt;Ann");
    expect(mail.html).toContain("/join/id1");
    const file = calendarFile({ id: "1", title: "A, B", startsAt: data.startsAt, endsAt: data.startsAt, url: "https://site.test/join/1" });
    expect(file).toContain("SUMMARY:A\\, B");
    expect(mail.html + mail.text + file).not.toMatch(/zoom\.us/i);
  });
});
