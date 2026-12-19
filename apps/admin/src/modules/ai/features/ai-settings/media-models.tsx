import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import type { AiMediaState } from "../../shared/ai.service";
import { MEDIA_KIND_NAME, priceText, usdText } from "./ai-settings.schema";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const n = (value: number) => value.toLocaleString("en");

/**
 * Pictures and 3D models (ai-media.md): the model of each kind, its published prices as read from
 * the provider, and the last 30 days. The kill switch is the flag ai_media.
 */
export function MediaModels({ media }: { media: AiMediaState[] }) {
  if (media.length === 0) return null;
  if (media.every((kind) => kind.provider === null)) {
    return (
      <Alert variant="warning">
        <AlertDescription>No media provider is set on the server (AI_MEDIA_PROVIDER), so designs and 3D models are refused.</AlertDescription>
      </Alert>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Designs and 3D models</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm text-muted-foreground">
          One call makes one file. Before a call, the dearest price the request can reach is held,
          with every extra; the charge is the provider&apos;s own cost. A call that makes nothing
          is charged nothing. Open while the flag ai_media is on.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kind, 30 days</TableHead>
              <TableHead>Model</TableHead>
              <TableHead>Made</TableHead>
              <TableHead>Failed</TableHead>
              <TableHead>Made, not kept</TableHead>
              <TableHead>Credits</TableHead>
              <TableHead>Cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {media.map((kind) => (
              <TableRow key={kind.kind}>
                <TableRowHeader>{MEDIA_KIND_NAME[kind.kind]}</TableRowHeader>
                <TableCell className="break-all">{kind.model ?? "None"}</TableCell>
                <TableCell>{n(kind.made)}</TableCell>
                <TableCell>{n(kind.failed)}</TableCell>
                <TableCell>{n(kind.notKept)}</TableCell>
                <TableCell>{n(kind.credits)}</TableCell>
                <TableCell>{`$${usdText(kind.costMicroUsd)}`}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-sm text-muted-foreground">
          Made, not kept: files the provider made and charged for that could not be stored. The
          customer is charged nothing; the cost is counted.
        </p>
        {media.map((kind) => (
          <div key={kind.kind} className="space-y-2">
            <h3 className="text-sm font-semibold">{`${MEDIA_KIND_NAME[kind.kind]} prices`}</h3>
            {kind.facts ? (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{`${kind.model}`}</TableHead>
                      <TableHead>Charged</TableHead>
                      <TableHead>Price</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {kind.facts.prices.map((price, index) => {
                      const text = priceText(price);
                      return (
                        <TableRow key={index}>
                          <TableRowHeader>{price.label ?? "Standard"}</TableRowHeader>
                          <TableCell>{text.charged}</TableCell>
                          <TableCell>{text.amount}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <p className="text-sm text-muted-foreground">
                  {`Last read ${dateTime.format(new Date(kind.facts.fetchedAt))}; last changed ${dateTime.format(new Date(kind.facts.changedAt))}. Read every day, and with "Read prices now".`}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Not read yet. They are read at the first use, every day, and with &quot;Read prices now&quot;.</p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
