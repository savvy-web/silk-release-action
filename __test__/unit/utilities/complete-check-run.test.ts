/**
 * Tests for `completeCheckRun`, the degrade-to-warning wrapper every
 * `CheckRun.complete` call in `src/` goes through (issue #563).
 */

import type { CheckRunOutput as CheckRunOutputType } from "@effected/github";
import { CheckRun, CheckRunOutput, GitHubError, Repo, RepoRef } from "@effected/github";
import { Effect, Layer, Logger } from "effect";
import { describe, expect, it } from "vitest";
import { completeCheckRun } from "../../../src/utils/complete-check-run.js";

interface Completed {
	readonly id: number;
	readonly conclusion: string;
	readonly output: CheckRunOutputType | undefined;
}

const run = (fail: boolean) => {
	const completed: Completed[] = [];
	const warnings: string[] = [];
	const layer = Layer.mergeAll(
		CheckRun.layerTest({
			complete: (id, conclusion, output) =>
				fail
					? Effect.fail(
							new GitHubError({ kind: "notFound", operation: "CheckRun.complete", reason: "PATCH failed (404)" }),
						)
					: Effect.sync(() => {
							completed.push({ id, conclusion, output });
						}),
		}),
		Layer.succeed(Repo, RepoRef.make({ owner: "owner", repo: "repo" })),
		Logger.layer([
			Logger.make(({ logLevel, message }) => {
				if (logLevel === "Warn") warnings.push(String(message));
			}),
		]),
	);
	const effect = completeCheckRun(
		"Create Release Branch",
		7,
		"success",
		CheckRunOutput.make({ title: "Done", summary: "body" }),
	).pipe(Effect.provide(layer));
	return Effect.runPromise(effect).then((ok) => ({ ok, completed, warnings }));
};

describe("completeCheckRun", () => {
	it("completes the run with the given conclusion and answers true", async () => {
		const { ok, completed, warnings } = await run(false);

		expect(ok).toBe(true);
		expect(completed).toEqual([{ id: 7, conclusion: "success", output: expect.anything() }]);
		expect(warnings).toEqual([]);
	});

	it("answers false and logs a warning naming the check when completing fails, instead of failing", async () => {
		const { ok, completed, warnings } = await run(true);

		expect(ok).toBe(false);
		expect(completed).toEqual([]);
		expect(warnings).toHaveLength(1);
		expect(warnings[0]).toContain('Failed to complete check run "Create Release Branch" (7)');
	});
});
