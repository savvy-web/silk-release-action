/**
 * The bundled silk changelog module.
 *
 * Since silk-effects 12 the changelog engine reads no environment: the host
 * that loads it must hand it a `ChangelogInfo` source, or every commit lookup
 * fails and each line silently loses its pull request link and author credit.
 * This worker is that host for Phase 1. These tests drive the real
 * `GitHubClient` and `ChangelogInfo` path through an injected `fetch`, so a
 * worker that builds no client cannot pass them.
 */

import { Changesets } from "@savvy-web/silk-effects";
import { describe, expect, it, vi } from "vitest";
import silk, { makeSilkChangelogFunctions } from "../../../src/changelog/silk.js";

const SHA = "f39017bb14fd8bdb8aa51aea34c57f96ba9bc36a";

const changeset = {
	id: "brave-pans-shout",
	summary: "fix: handle a missing config file",
	releases: [{ name: "pkg", type: "patch" as const }],
	commit: SHA,
};

const options = { repo: "acme/widget" };

/** A GitHub GraphQL answer for one commit that landed through PR #42 by octocat. */
const commitAnswer = () =>
	new Response(
		JSON.stringify({
			data: {
				repo__0: {
					[`commit__${SHA}`]: {
						commitUrl: `https://github.com/acme/widget/commit/${SHA}`,
						associatedPullRequests: {
							nodes: [
								{
									number: 42,
									url: "https://github.com/acme/widget/pull/42",
									mergedAt: "2026-12-01T00:00:00Z",
									author: { login: "octocat", url: "https://github.com/octocat" },
								},
							],
						},
						author: { user: { login: "octocat", url: "https://github.com/octocat" } },
					},
				},
			},
		}),
		{ status: 200, headers: { "content-type": "application/json" } },
	);

const authorizationOf = (init: RequestInit | undefined): string | null =>
	new Headers(init?.headers).get("authorization");

describe("src/changelog/silk", () => {
	it("default export exposes the changesets ChangelogFunctions surface", () => {
		expect(typeof silk.getReleaseLine).toBe("function");
		expect(typeof silk.getDependencyReleaseLine).toBe("function");
	});

	it("is not the engine's zero-config export, which has no GitHub client", () => {
		expect(silk).not.toBe(Changesets.changelogFunctions);
	});

	it("credits the pull request and author when GITHUB_TOKEN is set", async () => {
		const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => commitAnswer());
		const functions = makeSilkChangelogFunctions({
			env: () => ({ GITHUB_TOKEN: "ghs_installation" }),
			fetch,
			logMode: "silent",
		});

		const line = await functions.getReleaseLine(changeset, "patch", options);

		expect(fetch).toHaveBeenCalledTimes(1);
		expect(authorizationOf(fetch.mock.calls[0]?.[1])).toContain("ghs_installation");
		expect(line).toContain("[#42](https://github.com/acme/widget/pull/42)");
		expect(line).toContain("[@octocat](https://github.com/octocat)");
	});

	// Phase 1 sets GITHUB_TOKEN only around `ReleasePlanner.apply`. The token has
	// to be read when the client is first needed, not when the module loads, or a
	// module loaded outside that window keeps a token-less client for good.
	it("reads the token at the first lookup, not when the functions are made", async () => {
		const env: Record<string, string | undefined> = {};
		const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => commitAnswer());
		const functions = makeSilkChangelogFunctions({ env: () => env, fetch, logMode: "silent" });

		env.GITHUB_TOKEN = "ghs_late";
		const line = await functions.getReleaseLine(changeset, "patch", options);

		expect(authorizationOf(fetch.mock.calls[0]?.[1])).toContain("ghs_late");
		expect(line).toContain("#42");
	});

	it("sends GitHub Enterprise lookups to GITHUB_API_URL", async () => {
		const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => commitAnswer());
		const functions = makeSilkChangelogFunctions({
			env: () => ({ GITHUB_TOKEN: "ghs_installation", GITHUB_API_URL: "https://github.acme.com/api/v3" }),
			fetch,
			logMode: "silent",
		});

		await functions.getReleaseLine(changeset, "patch", options);

		expect(String(fetch.mock.calls[0]?.[0])).toMatch(/^https:\/\/github\.acme\.com\/api\//);
	});

	it("renders the line without attribution, and sends nothing, when there is no token", async () => {
		const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => commitAnswer());
		const functions = makeSilkChangelogFunctions({ env: () => ({}), fetch, logMode: "silent" });

		const line = await functions.getReleaseLine(changeset, "patch", options);

		expect(fetch).not.toHaveBeenCalled();
		expect(line).toContain("handle a missing config file");
		expect(line).not.toContain("#42");
	});
});
