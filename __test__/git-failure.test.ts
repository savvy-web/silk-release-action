import { describe, expect, it } from "@effect/vitest";
import { GitCommandError } from "@effected/git";
import { Effect, Logger } from "effect";
import { logGitOutput } from "../src/utils/log-git-output.js";

const run = <E>(error: E) => {
	const lines: string[] = [];
	const capture = Logger.make<unknown, void>(({ message }) => {
		lines.push(Array.isArray(message) ? message.join(" ") : String(message));
	});
	return Effect.flip(logGitOutput(Effect.fail(error))).pipe(
		Effect.map((failure) => ({ failure, lines })),
		Effect.provide(Logger.layer([capture])),
	);
};

describe("logGitOutput", () => {
	it.effect("logs what git printed, which the error's message leaves out, and fails with the same error", () =>
		Effect.gen(function* () {
			const error = GitCommandError.make({
				kind: "failed",
				args: ["checkout", "main"],
				cwd: "/repo",
				exitCode: 128,
				stderr: "fatal: unable to access the remote",
			});
			expect(error.message).not.toContain("unable to access the remote");

			const { failure, lines } = yield* run(error);
			expect(failure).toBe(error);
			expect(lines).toHaveLength(1);
			expect(lines[0]).toContain("fatal: unable to access the remote");
		}),
	);

	it.effect("logs nothing for any other failure", () =>
		Effect.gen(function* () {
			const { failure, lines } = yield* run(new Error("not git"));
			expect(failure.message).toBe("not git");
			expect(lines).toEqual([]);
		}),
	);
});
