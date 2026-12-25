/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as auth from "../auth.js";
import type * as board from "../board.js";
import type * as boardSquares from "../boardSquares.js";
import type * as buddies from "../buddies.js";
import type * as crons from "../crons.js";
import type * as dailyMood from "../dailyMood.js";
import type * as days from "../days.js";
import type * as giftShops from "../giftShops.js";
import type * as gifts from "../gifts.js";
import type * as goals from "../goals.js";
import type * as grounding from "../grounding.js";
import type * as groundingTasks from "../groundingTasks.js";
import type * as hugs from "../hugs.js";
import type * as ideas from "../ideas.js";
import type * as journal from "../journal.js";
import type * as kernels from "../kernels.js";
import type * as lib from "../lib.js";
import type * as locks from "../locks.js";
import type * as moodLogs from "../moodLogs.js";
import type * as newYear from "../newYear.js";
import type * as newYearEvent from "../newYearEvent.js";
import type * as newYearInvites from "../newYearInvites.js";
import type * as postcards from "../postcards.js";
import type * as push from "../push.js";
import type * as pushStore from "../pushStore.js";
import type * as routineSteps from "../routineSteps.js";
import type * as routineValidators from "../routineValidators.js";
import type * as routines from "../routines.js";
import type * as sealed from "../sealed.js";
import type * as songs from "../songs.js";
import type * as sos from "../sos.js";
import type * as stickers from "../stickers.js";
import type * as study from "../study.js";
import type * as studyValidators from "../studyValidators.js";
import type * as support from "../support.js";
import type * as users from "../users.js";
import type * as videoMessages from "../videoMessages.js";
import type * as videos from "../videos.js";
import type * as wakeUp from "../wakeUp.js";
import type * as weeklyGoals from "../weeklyGoals.js";
import type * as youtube from "../youtube.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  auth: typeof auth;
  board: typeof board;
  boardSquares: typeof boardSquares;
  buddies: typeof buddies;
  crons: typeof crons;
  dailyMood: typeof dailyMood;
  days: typeof days;
  giftShops: typeof giftShops;
  gifts: typeof gifts;
  goals: typeof goals;
  grounding: typeof grounding;
  groundingTasks: typeof groundingTasks;
  hugs: typeof hugs;
  ideas: typeof ideas;
  journal: typeof journal;
  kernels: typeof kernels;
  lib: typeof lib;
  locks: typeof locks;
  moodLogs: typeof moodLogs;
  newYear: typeof newYear;
  newYearEvent: typeof newYearEvent;
  newYearInvites: typeof newYearInvites;
  postcards: typeof postcards;
  push: typeof push;
  pushStore: typeof pushStore;
  routineSteps: typeof routineSteps;
  routineValidators: typeof routineValidators;
  routines: typeof routines;
  sealed: typeof sealed;
  songs: typeof songs;
  sos: typeof sos;
  stickers: typeof stickers;
  study: typeof study;
  studyValidators: typeof studyValidators;
  support: typeof support;
  users: typeof users;
  videoMessages: typeof videoMessages;
  videos: typeof videos;
  wakeUp: typeof wakeUp;
  weeklyGoals: typeof weeklyGoals;
  youtube: typeof youtube;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPasskey: import("@convex-dev/auth/components/passkey/_generated/component.js").ComponentApi<"authPasskey">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
