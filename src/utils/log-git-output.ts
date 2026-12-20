import { GitCommandError } from "@effected/git";
import { Effect } from "effect";

/**
 * Log what git printed when `self` fails on a git command, then fail the same
 * way.
 *
 * @remarks
 * `GitCommandError.message` names the command and its exit code but never
 * git's own text, so the `fatal: …` line that says why would otherwise reach
 * nobody. The kit masks credentials in that text before it stores it.
 *
 * @public
 */
export const logGitOutput = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
	self.pipe(
		Effect.tapError((error) =>
			error instanceof GitCommandError ? Effect.logError(error.messageWithOutput()) : Effect.void,
		),
	);
