/**
 * Bundled silk changelog generator — the action-shipped module the changesets
 * engine `import()`s when Phase 1 versions natively with no consumer
 * `node_modules`. Mapped from the ids `@savvy-web/changelog`,
 * `@savvy-web/silk/changesets/changelog`, and
 * `@savvy-web/changesets/changelog` (see `src/utils/native-version.ts`).
 *
 * @remarks
 * This module is the changelog engine's **host**. Since silk-effects 12 the
 * engine reads no environment: whoever installs the functions must hand it a
 * `ChangelogInfo` source, and without one every commit lookup fails and each
 * line silently loses its pull request link and author credit (savvy-web/systems#947).
 * The engine's zero-config `Changesets.changelogFunctions` is exactly that
 * no-source build, so this module does not re-export it.
 *
 * The token is the App installation token `runNativeVersion` sets as
 * `GITHUB_TOKEN` around `ReleasePlanner.apply`. It is read when the engine
 * first builds its client — inside that window — never when this module
 * loads, so a module loaded early cannot pin a token-less client.
 */

import type { ChangelogFunctions } from "@effected/changesets";
import type { ChangelogInfo } from "@effected/github";
import { ChangelogInfo as ChangelogInfoService, GitHubClient, GitHubGraphQLError } from "@effected/github";
import { Changesets } from "@savvy-web/silk-effects";
import { Effect, Layer, Redacted } from "effect";

/** The environment variables this host reads. */
type HostEnv = Readonly<Record<string, string | undefined>>;

/**
 * Options for {@link makeSilkChangelogFunctions}. Every member exists so a test
 * can drive the real client path; production takes the defaults.
 *
 * @public
 */
export interface SilkChangelogOptions {
	/** Where `GITHUB_TOKEN` and the API root are read from. Defaults to `process.env`. */
	readonly env?: (() => HostEnv) | undefined;
	/** A replacement for the global `fetch`, handed to `GitHubClient.layerFromToken`. */
	readonly fetch?: typeof globalThis.fetch | undefined;
	/** How lookup warnings are emitted. Defaults to `"github"` under Actions, `"stderr"` otherwise. */
	readonly logMode?: Changesets.ChangesetLogModeValue | undefined;
}

/**
 * The GitHub API root for a GitHub Enterprise Server, or `undefined` for
 * github.com. `GITHUB_API_URL` is what Actions sets; `GITHUB_GRAPHQL_URL` is
 * the variable `@changesets/get-github-info` documented, mapped to its REST
 * root. The same reading `@savvy-web/changelog` applies.
 */
const apiBaseUrl = (env: HostEnv): string | undefined => {
	const api = env.GITHUB_API_URL;
	if (api) return api;
	const graphql = env.GITHUB_GRAPHQL_URL;
	if (graphql && graphql !== "https://api.github.com/graphql") return graphql.replace(/\/graphql\/?$/, "/v3");
	return undefined;
};

/** Every lookup fails typed, sending nothing: the engine then renders the line without attribution. */
const noToken = (operation: string): GitHubGraphQLError =>
	new GitHubGraphQLError({
		kind: "unauthorized",
		operation,
		reason: "no GITHUB_TOKEN in the environment; changelog lines render without attribution",
		errors: [],
	});

const tokenless: Layer.Layer<ChangelogInfo> = ChangelogInfoService.layerTest({
	commit: () => Effect.fail(noToken("changelogInfo.commit")),
	pullRequest: () => Effect.fail(noToken("changelogInfo.pullRequest")),
});

/**
 * A `ChangelogInfo` layer over a `GitHubClient` built from the environment's
 * `GITHUB_TOKEN`, read when the layer builds.
 *
 * @param options - {@link SilkChangelogOptions}
 * @returns The layer the changelog engine builds its commit lookups from.
 *
 * @public
 */
export const changelogInfoFromEnv = (options: SilkChangelogOptions = {}): Layer.Layer<ChangelogInfo> =>
	Layer.unwrap(
		Effect.sync(() => {
			const env = options.env?.() ?? process.env;
			const token = env.GITHUB_TOKEN;
			if (!token) return tokenless;
			const baseUrl = apiBaseUrl(env);
			const client = GitHubClient.layerFromToken({
				token: Redacted.make(token),
				userAgent: "silk-release-action",
				...(baseUrl === undefined ? {} : { baseUrl }),
				...(options.fetch === undefined ? {} : { fetch: options.fetch }),
			});
			return ChangelogInfoService.layer.pipe(Layer.provide(client));
		}),
	);

/**
 * Build the changesets `ChangelogFunctions` this worker ships, with a GitHub
 * client for commit attribution.
 *
 * @param options - {@link SilkChangelogOptions}; omit in production.
 * @returns A changesets `ChangelogFunctions` object.
 *
 * @public
 */
export const makeSilkChangelogFunctions = (options: SilkChangelogOptions = {}): ChangelogFunctions =>
	Changesets.makeChangelogFunctions({
		logMode: options.logMode ?? (process.env.GITHUB_ACTIONS === "true" ? "github" : "stderr"),
		changelogInfo: changelogInfoFromEnv(options),
	});

export default makeSilkChangelogFunctions();
