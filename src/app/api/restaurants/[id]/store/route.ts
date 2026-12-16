import { z } from "zod";
import { readJsonRequest } from "@/shared/lib/json-body";
import { privateJson } from "@/shared/lib/private-response";
import { access, privateHeaders } from "@/shared/lib/personal-access";
import { versionSchema } from "@/shared/lib/catalog";
import {
  applyStoreChange,
  catalogFailure,
} from "@/shared/lib/personal-catalog";

type Context = { params: Promise<{ id: string }> };

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refresh"), expectedUpdatedAt: versionSchema }),
  z.object({
    action: z.literal("relocate"),
    expectedUpdatedAt: versionSchema,
    placeId: z.string().trim().min(1).max(40),
  }),
]);

/** 저장한 맛집에 최신 가게 정보를 반영하거나, 옮긴 가게로 저장을 옮긴다. docs/features/store-changes.md */
export async function POST(request: Request, { params }: Context) {
  const a = await access(request);
  if (a.denied) return a.denied;
  const json = await readJsonRequest(request);
  if (!json.ok) return json.response;
  const body = schema.safeParse(json.value);
  if (!body.success)
    return privateJson(
      { message: "바꿀 내용과 버전을 확인해주세요." },
      { status: 400 },
    );
  try {
    return privateJson(
      await applyStoreChange(
        a.user.id,
        (await params).id,
        body.data.action,
        body.data.expectedUpdatedAt,
        body.data.action === "relocate" ? body.data.placeId : undefined,
      ),
      { headers: privateHeaders },
    );
  } catch (e) {
    return catalogFailure(e);
  }
}
