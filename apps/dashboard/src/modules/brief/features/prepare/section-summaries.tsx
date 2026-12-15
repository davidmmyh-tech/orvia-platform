import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { Brief } from "../../shared/brief.service";

/** The locked summary of each saved section. Rendering only. */

function Facts({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-[13px] text-muted-foreground">{label}</dt>
          <dd className="break-words text-[15px]" dir="auto">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Empty() {
  const { t } = useT();
  return <p className="text-muted-foreground">{t("brief.empty")}</p>;
}

export function BusinessSummary({ value, brandName }: { value: NonNullable<Brief["business"]>; brandName: string }) {
  const { t } = useT();
  return (
    <Facts
      rows={[
        [t("brief.business.name"), brandName],
        [t("brief.business.offer"), value.offer],
        [t("brief.business.category"), t(`brief.category.${value.category}`)],
        [t("brief.business.sellsVia"), value.sellsVia.map((via) => t(`brief.sellsVia.${via}`)).join(", ")],
        [t("brief.business.customersIn"), value.customersIn],
        [t("brief.business.sendTo"), value.sendTo || t("brief.business.sendTo.none")],
      ]}
    />
  );
}

export function AudienceSummary({ value }: { value: NonNullable<Brief["audience"]> }) {
  const { t } = useT();
  const rows: [string, ReactNode][] = [
    [t("brief.audience.who"), value.who],
    [t("brief.audience.why"), value.why],
    [t("brief.audience.language"), t(`brief.language.${value.language}`)],
  ];
  if (value.dialect) rows.push([t("brief.audience.dialect"), t(`brief.dialect.${value.dialect}`)]);
  return <Facts rows={rows} />;
}

export function VoiceSummary({ value }: { value: NonNullable<Brief["voice"]> }) {
  const { t } = useT();
  const list = (words: string[]) => (words.length > 0 ? words.join(", ") : t("brief.none"));
  const rows: [string, ReactNode][] = [
    [t("brief.voice.tones"), value.tones.map((tone) => t(`brief.tone.${tone}`)).join(", ")],
    [t("brief.voice.wordsToUse"), list(value.wordsToUse)],
    [t("brief.voice.wordsToAvoid"), list(value.wordsToAvoid)],
    [t("brief.voice.emoji"), t(`brief.emoji.${value.emoji}`)],
  ];
  if (value.sample) rows.push([t("brief.voice.sample"), value.sample]);
  return <Facts rows={rows} />;
}

export function GoalsSummary({ value }: { value: NonNullable<Brief["goals"]> }) {
  const { t } = useT();
  const rows: [string, ReactNode][] = [
    [t("brief.goals.mainGoal"), t(`brief.goal.${value.mainGoal}`)],
    [
      t("brief.goals.seasons"),
      value.seasons.length > 0
        ? value.seasons.map((season) => t(`brief.season.${season}`)).join(", ")
        : t("brief.none"),
    ],
  ];
  if (value.ownDates) rows.push([t("brief.goals.ownDates"), value.ownDates]);
  return <Facts rows={rows} />;
}

export function ChannelsSummary({ value }: { value: NonNullable<Brief["channels"]> }) {
  const { t } = useT();
  if (value.items.length === 0) return <Empty />;
  return (
    <ul className="space-y-2">
      {value.items.map((item, index) => (
        <li key={index} className="flex flex-wrap gap-x-3 text-[15px]">
          <span className="text-muted-foreground">{t(`brief.channel.${item.channel}`)}</span>
          <span className="break-all" dir="auto">
            {item.handle}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function RulesSummary({ value }: { value: NonNullable<Brief["rules"]> }) {
  const { t } = useT();
  const rows: [string, ReactNode][] = [
    [
      t("brief.rules.neverSay"),
      value.neverSay.length > 0 ? (
        <ul className="list-disc space-y-1 ps-5">
          {value.neverSay.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        t("brief.none")
      ),
    ],
  ];
  if (value.competitors) rows.push([t("brief.rules.competitors"), value.competitors]);
  if (value.difference) rows.push([t("brief.rules.difference"), value.difference]);
  return <Facts rows={rows} />;
}
