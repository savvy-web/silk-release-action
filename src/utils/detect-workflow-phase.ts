/**
 * Detect which workflow phase should run from the current git context.
 *
 * @remarks
 * Looks at the event name, ref, and (for push events on `main`) queries
 * GitHub for PR associations to decide between:
 *
 * - **Phase 3a (close-issues)** — `pull_request` event where the release
 *   PR was merged.
 * - **Phase 3 (publishing)** — push to `main` whose SHA came from a
 *   merged release PR.
 * - **Phase 2 (validation)** — push to the release branch.
 * - **Phase 1 (branch-management)** — push to `main` that is not a
 *   release commit.
 * - **none** — anything else.
 */

import type { GitHubError, Repo } from "@effected/github";
import { PullRequest } from "@effected/github";
import type { ActionEnvironmentError } from "@effected/github-actions";
import { ActionEnvironment } from "@effected/github-actions";
import { Duration, Effect, Option } from "effect";
import { readEventPayload } from "./event-payload.js";

/**
 * The six phases this action knows how to dispatch.
 *
 * @remarks
 * `snapshot` is **explicit-only**: nothing below ever returns it from
 * detection. It exists solely as a `phase` input value, because a snapshot
 * publish is a deliberate human dispatch, never a consequence of a push.
 */
export type WorkflowPhase = "branch-management" | "validation" | "publishing" | "close-issues" | "snapshot" | "none";

/**
 * Phase detection result.
 */
export interface PhaseDetectionResult {
	phase: WorkflowPhase;
	reason: string;
	isReleaseBranch: boolean;
	isMainBranch: boolean;
	isReleaseCommit: boolean;
	mergedReleasePRNumber?: number;
	isPullRequestEvent: boolean;
	isPRMerged: boolean;
	isReleasePRMerged: boolean;
	commitMessage: string;
}

/**
 * Options for {@link detectWorkflowPhase}.
 */
export interface PhaseDetectionOptions {
	releaseBranch: string;
	targetBranch: string;
	/**
	 * Explicit phase override. When provided, detection short-circuits and
	 * the only API call made is to backfill `mergedReleasePRNumber` for
	 * `publishing` / `close-issues`.
	 */
	explicitPhase?: WorkflowPhase;
}

// The event payload shape and its reader now live in `event-payload.ts`, decoded
// through a schema once instead of parsed and cast here and in `main.ts`.

/**
 * One attempt at detecting a release commit. Tries two strategies:
 *
 * 1. `listAssociatedWithCommit` — fast and accurate when the
 *    branch still exists.
 * 2. List recent closed PRs from the release branch and match
 *    `merge_commit_sha` — works after the branch is auto-deleted.
 *
 * @internal
 */
const attemptReleaseCommitDetection = (
	releaseBranch: string,
	targetBranch: string,
): Effect.Effect<
	{ isReleaseCommit: boolean; mergedPR?: { number: number } },
	ActionEnvironmentError | GitHubError,
	ActionEnvironment | PullRequest | Repo
> =>
	Effect.gen(function* () {
		const env = yield* ActionEnvironment;
		const pr = yield* PullRequest;
		const { sha, repository } = yield* env.pickGitHub("sha", "repository");
		const [owner] = repository.split("/");

		// Strategy 1: associated PRs.
		const associated = yield* Effect.result(pr.listAssociatedWithCommit(sha));

		if (associated._tag === "Success") {
			const match = associated.success.find(
				// `mergedAt` is an `Option<DateTime>` on the kit's shape, NOT `string | null`.
				// `(opt ?? null) !== null` is ALWAYS true for an Option — `Option.none()` is
				// an object — which would treat every closed-but-unmerged PR as merged and
				// fire the publishing phase on it.
				(p) => Option.isSome(p.mergedAt) && p.head === releaseBranch && p.base === targetBranch,
			);
			if (match) {
				yield* Effect.logInfo(
					`Detected merged release PR #${match.number} from ${releaseBranch} (via commit association)`,
				);
				return { isReleaseCommit: true, mergedPR: { number: match.number } };
			}
		} else {
			yield* Effect.logWarning(`Failed to check for associated PRs: ${associated.failure.reason}`);
		}

		// Strategy 2: list closed PRs from the release branch.
		yield* Effect.logInfo(`Checking for merged release PRs with merge_commit_sha matching ${sha}`);
		// `mergeCommits: true`, or this can never match (issue #548): the REST list
		// no longer carries `merge_commit_sha`, so the kit leaves `mergeCommitSha`
		// absent unless asked and fills it from GraphQL.
		const closed = yield* Effect.result(
			pr.list({ state: "closed", head: `${owner}:${releaseBranch}`, base: targetBranch, mergeCommits: true }),
		);

		if (closed._tag === "Success") {
			const match = closed.success.find((p) => Option.isSome(p.mergedAt) && p.mergeCommitSha === sha);
			if (match) {
				yield* Effect.logInfo(
					`Detected merged release PR #${match.number} from ${releaseBranch} (via merge_commit_sha match)`,
				);
				return { isReleaseCommit: true, mergedPR: { number: match.number } };
			}
			yield* Effect.logInfo(`No merged release PR found matching commit ${sha}`);
			return { isReleaseCommit: false };
		}

		yield* Effect.logWarning(`Failed to check for merged PRs: ${closed.failure.reason}`);
		return { isReleaseCommit: false };
	});

/**
 * Retry-aware release-commit detection — handles GitHub API eventual
 * consistency after PR merge.
 *
 * @internal
 */
const detectReleaseCommit = (
	releaseBranch: string,
	targetBranch: string,
): Effect.Effect<
	{ isReleaseCommit: boolean; mergedPR?: { number: number } },
	ActionEnvironmentError | GitHubError,
	ActionEnvironment | PullRequest | Repo
> =>
	Effect.gen(function* () {
		const maxRetries = 3;
		const retryDelay = Duration.seconds(5);

		for (let attempt = 1; attempt <= maxRetries; attempt++) {
			const result = yield* attemptReleaseCommitDetection(releaseBranch, targetBranch);
			if (result.isReleaseCommit) return result;
			if (attempt < maxRetries) {
				yield* Effect.logInfo(
					`Release commit not detected on attempt ${attempt}/${maxRetries}, waiting ${Duration.toSeconds(retryDelay)}s before retry...`,
				);
				yield* Effect.sleep(retryDelay);
			}
		}

		yield* Effect.logInfo(`No merged release PR found after ${maxRetries} attempts`);
		return { isReleaseCommit: false };
	});

/**
 * Determine the workflow phase to run.
 *
 * @public
 */
export const detectWorkflowPhase = (
	options: PhaseDetectionOptions,
): Effect.Effect<PhaseDetectionResult, ActionEnvironmentError | GitHubError, ActionEnvironment | PullRequest | Repo> =>
	Effect.gen(function* () {
		const env = yield* ActionEnvironment;
		const { releaseBranch, targetBranch, explicitPhase } = options;

		const { ref, eventName } = yield* env.pickGitHub("ref", "eventName");
		const payload = yield* readEventPayload();

		const commitMessage = payload.head_commit?.message ?? "";
		const isReleaseBranch = ref === `refs/heads/${releaseBranch}`;
		const isMainBranch = ref === `refs/heads/${targetBranch}`;

		const isPullRequestEvent = eventName === "pull_request";
		const pullRequest = payload.pull_request;
		const isPRMerged = isPullRequestEvent && pullRequest?.merged === true;
		const isReleasePRMerged =
			isPRMerged === true && pullRequest?.head?.ref === releaseBranch && pullRequest?.base?.ref === targetBranch;

		const truncatedCommit = commitMessage.substring(0, 100) + (commitMessage.length > 100 ? "..." : "");

		// Explicit phase override.
		if (explicitPhase !== undefined) {
			const result: PhaseDetectionResult = {
				phase: explicitPhase,
				reason: `Explicit phase provided: ${explicitPhase}`,
				isReleaseBranch,
				isMainBranch,
				isReleaseCommit: false,
				isPullRequestEvent,
				isPRMerged: isPRMerged === true,
				isReleasePRMerged: isReleasePRMerged === true,
				commitMessage: truncatedCommit,
			};

			if (explicitPhase === "publishing" && isMainBranch && eventName === "push") {
				const detection = yield* detectReleaseCommit(releaseBranch, targetBranch);
				result.isReleaseCommit = detection.isReleaseCommit;
				if (detection.mergedPR) result.mergedReleasePRNumber = detection.mergedPR.number;
			}
			if (explicitPhase === "close-issues" && pullRequest !== undefined) {
				result.mergedReleasePRNumber = pullRequest.number;
				result.isReleaseCommit = true;
			}
			return result;
		}

		// Phase 3a: close-issues on release-PR merge.
		if (isReleasePRMerged === true && pullRequest !== undefined) {
			return {
				phase: "close-issues",
				reason: `Release PR #${pullRequest.number} merged via pull_request event`,
				isReleaseBranch,
				isMainBranch,
				isReleaseCommit: true,
				mergedReleasePRNumber: pullRequest.number,
				isPullRequestEvent,
				isPRMerged: isPRMerged === true,
				isReleasePRMerged: true,
				commitMessage: truncatedCommit,
			};
		}

		// Push to main: detect release commit.
		let mergedPR: { number: number } | undefined;
		let isReleaseCommit = false;
		if (isMainBranch && eventName === "push") {
			const detection = yield* detectReleaseCommit(releaseBranch, targetBranch);
			isReleaseCommit = detection.isReleaseCommit;
			mergedPR = detection.mergedPR;
		}

		const baseResult: PhaseDetectionResult = {
			phase: "none",
			reason: "",
			isReleaseBranch,
			isMainBranch,
			isReleaseCommit,
			isPullRequestEvent,
			isPRMerged: isPRMerged === true,
			isReleasePRMerged: isReleasePRMerged === true,
			commitMessage: truncatedCommit,
		};
		if (mergedPR) baseResult.mergedReleasePRNumber = mergedPR.number;

		// Phase 3: publishing.
		if (isMainBranch && isReleaseCommit) {
			baseResult.phase = "publishing";
			baseResult.reason = mergedPR
				? `Merged release PR #${mergedPR.number} from ${releaseBranch}`
				: `Release commit detected on ${targetBranch}`;
			return baseResult;
		}

		// Phase 2: validation.
		if (isReleaseBranch) {
			baseResult.phase = "validation";
			baseResult.reason = `Push to release branch ${releaseBranch}`;
			return baseResult;
		}

		// Phase 1: branch-management.
		if (isMainBranch && !isReleaseCommit) {
			baseResult.phase = "branch-management";
			baseResult.reason = `Push to ${targetBranch} (not a release commit)`;
			return baseResult;
		}

		baseResult.reason = `Not on ${targetBranch} or ${releaseBranch} branch`;
		return baseResult;
	});
