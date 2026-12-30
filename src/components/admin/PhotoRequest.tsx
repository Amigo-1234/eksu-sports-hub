import { photoRequest } from "@/lib/admin/photo-request";
import { SendMessage } from "./SendMessage";

/** The message that asks for a photo and permission. */
export function PhotoRequest({ player, team }: { player: string | null; team: string }) {
  return <SendMessage text={photoRequest(player, team)} label={player ? `Copy message for ${player}` : "Copy message for the whole team"} />;
}
