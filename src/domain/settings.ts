import { DEFAULT_MODEL, findModel } from "@/agent/models";
import { UserFacingError } from "@/agent/errors";
import { db } from "@/lib/db";

/** Odczytuje ustawienia zespołu; przy pierwszym uruchomieniu tworzy domyślne. */
export async function getSettings() {
  const settings = await db.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, activeModel: DEFAULT_MODEL } });
  // Model mógł zniknąć z pliku konfiguracyjnego, wtedy wracamy do domyślnego.
  return findModel(settings.activeModel) ? settings : { ...settings, activeModel: DEFAULT_MODEL };
}

export async function setActiveModel(id: string) {
  if (!findModel(id)) throw new UserFacingError("Nie znam takiego modelu.");
  await getSettings();
  await db.settings.update({ where: { id: 1 }, data: { activeModel: id } });
}
