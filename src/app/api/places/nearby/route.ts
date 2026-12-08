import { externalMode, placesFetch } from "@/shared/lib/google-places/provider";
import { access } from "@/shared/lib/personal-access";
import {
  recordExternalFailure,
  reservePersonalRequest,
} from "@/shared/lib/google-places/personal-budget";
import { handlePlaceNearby } from "@/shared/lib/google-places/nearby-handler";

export const runtime = "nodejs";

/** 지도에서 누른 위치 주변의 음식점. 로그인 세션과 외부 API 사용량 한도를 확인한다. */
export async function GET(request: Request) {
  const a = await access(request);
  if (a.denied) return a.denied;
  return handlePlaceNearby(request, {
    enabled:
      externalMode() === "mock" || process.env.GOOGLE_PLACES_ENABLED === "true",
    apiKey:
      externalMode() === "mock" ? "mock" : process.env.GOOGLE_PLACES_API_KEY,
    reserve: () => reservePersonalRequest(a.user.id, "NEARBY"),
    fetcher: placesFetch(),
    onFailure: () => recordExternalFailure("NEARBY"),
  });
}
