import { z } from "zod";
import { myProfile, updateProfile } from "@/shared/lib/community";
import { communityRoute, readInput } from "@/shared/lib/community-route";

const schema = z
  .object({
    nickname: z.string().max(100).optional(),
    publicSaves: z.boolean().optional(),
  })
  .refine((v) => v.nickname !== undefined || v.publicSaves !== undefined);

/** 내 프로필: 닉네임, 저장 목록 공개 여부, 팔로워 수, 팔로우한 사람 */
export function GET(request: Request) {
  return communityRoute(request, (user) => myProfile(user.id));
}
export function PATCH(request: Request) {
  return communityRoute(request, async (user) => {
    const input = await readInput(request, schema, "프로필을 확인해주세요.");
    return "response" in input
      ? input.response
      : updateProfile(user, input.data);
  });
}
