import { MessageSquare, RefreshCw, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatWhatsAppDate,
  type WhatsAppConnection,
} from "@/features/whatsapp/whatsapp-store";

interface WhatsAppConnectionCardProps {
  connection: WhatsAppConnection;
  onDisconnect: (connection: WhatsAppConnection) => void;
  onSendTestMessage: (connection: WhatsAppConnection) => void;
  onRefreshSync: (connection: WhatsAppConnection) => void;
}

export function WhatsAppConnectionCard({
  connection,
  onDisconnect,
  onSendTestMessage,
  onRefreshSync,
}: WhatsAppConnectionCardProps) {
  return (
    <div className="rounded-[28px] border border-[rgba(15,23,42,0.08)] bg-card p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-0 bg-success-soft text-success-ink hover:bg-success-soft">
              Connected
            </Badge>
            <Badge variant="outline" className="border-[#BFDBFE] bg-info-soft text-info-ink">
              {connection.providerLabel}
            </Badge>
          </div>

          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-muted-foreground">
              WhatsApp Number
            </p>
            <h3 className="mt-2 text-2xl font-semibold text-foreground">
              {connection.phoneNumber}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{connection.descriptor}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[rgba(15,23,42,0.06)] bg-soft p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Provider
              </p>
              <p className="mt-2 text-sm font-medium text-foreground">
                {connection.providerLabel}
              </p>
            </div>
            <div className="rounded-2xl border border-[rgba(15,23,42,0.06)] bg-soft p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Last Sync Time
              </p>
              <p className="mt-2 text-sm font-medium text-foreground">
                {formatWhatsAppDate(connection.lastSyncTime)}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
          <Button
            type="button"
            onClick={() => onSendTestMessage(connection)}
            className="h-11 rounded-xl bg-[#0F766E] px-5 text-white hover:bg-[#115E59]"
          >
            <MessageSquare />
            Send Test Message
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl border-line-2 px-5"
            onClick={() => onRefreshSync(connection)}
          >
            <RefreshCw />
            Refresh Sync
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl border-destructive/40 px-5 text-destructive-ink hover:bg-destructive-soft hover:text-destructive-ink"
            onClick={() => onDisconnect(connection)}
          >
            <Trash2 />
            Disconnect
          </Button>
        </div>
      </div>
    </div>
  );
}
