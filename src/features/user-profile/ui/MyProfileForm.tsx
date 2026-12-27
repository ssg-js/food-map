"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  NICKNAME_HINT,
  NICKNAME_MAX_LENGTH,
  PUBLIC_SAVES_NOTICE,
  communityQueryKeys,
  createCommunityApi,
  nicknameError,
  type MyProfile,
} from "@food-map/registration";

const api = createCommunityApi();

/** 내 프로필: 닉네임 만들기·바꾸기, 저장 목록 공개 스위치, 팔로워 수, 팔로우한 사람 */
export function MyProfileForm({ ownerId }: { ownerId: string }) {
  const profile = useQuery({
    queryKey: communityQueryKeys.me(ownerId),
    queryFn: api.me,
    retry: false,
  });
  if (profile.isPending)
    return (
      <div className="loading-state" role="status">
        <span className="spinner" />
        프로필을 불러오고 있어요
      </div>
    );
  if (profile.isError)
    return (
      <div className="feedback feedback-error" role="alert">
        <span>{profile.error.message}</span>
        <button
          type="button"
          className="text-button"
          onClick={() => void profile.refetch()}
        >
          다시 시도
        </button>
      </div>
    );
  return <Loaded ownerId={ownerId} profile={profile.data} />;
}

function Loaded({ ownerId, profile }: { ownerId: string; profile: MyProfile }) {
  const client = useQueryClient();
  const [nickname, setNickname] = useState(profile.nickname ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const update = useMutation({
    mutationFn: api.updateMe,
    onSuccess: (next) => {
      client.setQueryData(communityQueryKeys.me(ownerId), next);
      void client.invalidateQueries({
        queryKey: communityQueryKeys.reviewsAll(ownerId),
      });
      void client.invalidateQueries({
        queryKey: communityQueryKeys.socialAll(ownerId),
      });
    },
  });
  return (
    <div className="profile-panel">
      <form
        className="profile-section"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const found = nicknameError(nickname);
          setProblem(found);
          if (!found) update.mutate({ nickname });
        }}
      >
        <h2>닉네임</h2>
        <p className="field-help">
          리뷰와 공개 프로필에 보이는 이름이에요. 로그인 아이디는 다른 사람에게
          보이지 않아요.
        </p>
        <label htmlFor="profile-nickname">닉네임 ({NICKNAME_HINT})</label>
        <div className="profile-row">
          <input
            id="profile-nickname"
            value={nickname}
            maxLength={NICKNAME_MAX_LENGTH}
            autoComplete="off"
            onChange={(e) => setNickname(e.target.value)}
          />
          <button
            type="submit"
            className="button button-primary"
            disabled={update.isPending || nickname === profile.nickname}
          >
            {profile.nickname ? "바꾸기" : "만들기"}
          </button>
        </div>
        {(problem || update.isError) && (
          <p className="feedback feedback-error" role="alert">
            {problem ?? update.error?.message}
          </p>
        )}
        {profile.nickname && (
          <p>
            팔로워 <strong>{profile.followers}명</strong> ·{" "}
            <Link href={`/users/${encodeURIComponent(profile.nickname)}`}>
              내 공개 프로필 보기
            </Link>
          </p>
        )}
      </form>

      <section className="profile-section">
        <h2>저장 목록 공개</h2>
        <p className="field-help">{PUBLIC_SAVES_NOTICE}</p>
        <label className="profile-switch">
          <input
            type="checkbox"
            role="switch"
            checked={profile.publicSaves}
            disabled={update.isPending}
            onChange={(e) => update.mutate({ publicSaves: e.target.checked })}
          />
          저장한 맛집과 카테고리를 다른 사람에게 공개
        </label>
        <p className="field-help">
          끄면 프로필, 팔로워의 지도, 가게 키워드에서 바로 빠져요. 이미 쓴
          리뷰는 그대로 보여요.
        </p>
      </section>

      <section className="profile-section">
        <h2>팔로잉 {profile.following.length}명</h2>
        {profile.following.length ? (
          <ul className="profile-following">
            {profile.following.map((name) => (
              <li key={name}>
                <Link href={`/users/${encodeURIComponent(name)}`}>{name}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="field-help">
            가게 리뷰에서 입맛이 맞는 사람의 닉네임을 눌러 팔로우해보세요.
          </p>
        )}
      </section>
    </div>
  );
}
