import { redirect } from "next/navigation";

/** Preserve bookmarks from the former RASTRO page. */
export default function RastroAntigo() {
  redirect("/captura");
}
