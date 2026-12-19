import { ImageResponse } from "next/og";
import { C, Kicker, OgCard, OG_CONTENT_TYPE, OG_SIZE, ogAssets } from "@/lib/og";
import { barTowns } from "@/lib/bars";
import { getBars } from "@/lib/bars-query";

export const alt = "Bars and taverns in a Utah town, on Utah Drops";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image({ params }: { params: Promise<{ town: string }> }) {
  const [{ fonts, bg }, { town: slug }, { rows }] = await Promise.all([ogAssets(), params, getBars()]);
  const town = barTowns(rows).find((t) => t.slug === slug);
  const city = town?.city ?? "Utah";
  const citySize = city.length > 16 ? 84 : 100;
  return new ImageResponse(
    (
      <OgCard background={bg} footer="utahdrops.com · From DABS's license list · Independent, not DABS">
        <Kicker>{town ? `Where to drink · ${town.counties.join(" & ")}` : "Where to drink"}</Kicker>
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Serif", fontSize: 100, lineHeight: 1 }}>
          <div style={{ display: "flex" }}>Bars &amp; taverns</div>
          <div style={{ display: "flex", fontStyle: "italic", color: C.amber, fontSize: citySize }}>in {city}.</div>
        </div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 32, color: C.muted, maxWidth: 880, lineHeight: 1.35 }}>
          {town
            ? `${town.n} licensed bars, taverns and beer venues, and the house rules each license sets.`
            : "Every licensed bar, tavern and beer venue, and the house rules each license sets."}
        </div>
      </OgCard>
    ),
    { ...size, fonts }
  );
}
