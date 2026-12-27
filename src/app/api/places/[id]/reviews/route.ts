import { z } from "zod";
import {
  RATING_MAX,
  RATING_MIN,
  REVIEW_TEXT_MAX_LENGTH,
} from "@food-map/registration";
import {
  knownStore,
  listReviews,
  requireNickname,
  saveReview,
} from "@/shared/lib/community";
import {
  communityRoute,
  readInput,
  readPage,
} from "@/shared/lib/community-route";
import { storeDependencies } from "@/shared/lib/public-data/deps";
import { handlePlaceDetails } from "@/shared/lib/public-data/store-handlers";

type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  rating: z.number().int().min(RATING_MIN).max(RATING_MAX),
  text: z.string().trim().max(REVIEW_TEXT_MAX_LENGTH),
});

export function GET(request: Request, { params }: Context) {
  return communityRoute(request, async (user) =>
    listReviews((await params).id, user.id, readPage(request)),
  );
}

/** 별점과 리뷰를 쓰거나 고친다(가게마다 한 사람 하나). */
export function PUT(request: Request, { params }: Context) {
  return communityRoute(request, async (user) => {
    const { id } = await params;
    const input = await readInput(
      request,
      schema,
      `별점 ${RATING_MIN}~${RATING_MAX}점과 ${REVIEW_TEXT_MAX_LENGTH}자 이하의 글을 확인해주세요.`,
    );
    if ("response" in input) return input.response;
    await requireNickname(user.id);
    // 없는 가게 번호로 리뷰를 만들지 못하게 한다. 적재되지 않은 지역만 공공데이터를 부른다.
    if (!(await knownStore(id))) {
      const details = await handlePlaceDetails(
        request,
        id,
        storeDependencies(user.id, "DETAILS"),
      );
      if (!details.ok) return details;
    }
    return saveReview(user.id, id, input.data);
  });
}
