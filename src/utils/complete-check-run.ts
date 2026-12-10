/**
 * Complete a check run without letting the PATCH fail the phase.
 *
 * @remarks
 * A check run is how a step's result is *shown*. When completing it fails, the
 * work it reports has already happened: the release branch exists, the builds
 * ran, the issues are closed. Failing the phase at that point turns a display
 * problem into a failed release (issue #563, where a PATCH sent right after the
 * create answered 404 on a run that existed).
 *
 * `@effected/github` retries that stale 404 itself (effected#1330). This helper
 * covers whatever still fails after the kit's retries: it logs a warning that
 * names the check and returns `false`, and the caller keeps the check run's URL,
 * since the page exists and is merely left `in_progress`.
 *
 * Only typed `GitHubError`s are caught. A defect still propagates.
 *
 * @module utils/complete-check-run
 */

import type { CheckConclusion, CheckRunOutput, Repo } from "@effected/github";
import { CheckRun } from "@effected/github";
import { Effect } from "effect";

/**
 * Complete check run `id`, degrading a failure to a logged warning.
 *
 * @param title - The check-run name, used only in the warning.
 * @param id - The id `CheckRun.create` answered.
 * @param conclusion - The conclusion to report.
 * @param output - The check-run output.
 * @returns `true` when the run was completed, `false` when completing it failed.
 *
 * @public
 */
export const completeCheckRun = (
	title: string,
	id: number,
	conclusion: (typeof CheckConclusion.literals)[number],
	output: CheckRunOutput,
): Effect.Effect<boolean, never, CheckRun | Repo> =>
	Effect.gen(function* () {
		const checks = yield* CheckRun;
		return yield* checks.complete(id, conclusion, output).pipe(
			Effect.as(true),
			Effect.catch((e) =>
				Effect.logWarning(`Failed to complete check run "${title}" (${id}); it is left in progress: ${e.message}`).pipe(
					Effect.as(false),
				),
			),
		);
	});
