/*
 Copyright (c) 42Crunch Ltd. All rights reserved.
 Licensed under the GNU Affero General Public License version 3. See LICENSE.txt in the project root for license information.
*/

import * as core from "@actions/core";
import { bootstrap } from "global-agent";
import { ProxyAgent, fetch as undiciFetch } from "undici";

export type ProxyConfig = {
  httpProxy?: string;
  httpsProxy?: string;
};

let proxyConfig: ProxyConfig | undefined;

export function setupProxy(): ProxyConfig | undefined {
  const httpProxy = process.env["HTTP_PROXY"] || undefined;
  const httpsProxy = process.env["HTTPS_PROXY"] || undefined;

  if (!httpProxy && !httpsProxy) {
    return undefined;
  }

  // global-agent patches node's http/https modules, which covers
  // requests made with 'got' (42Crunch platform API, SARIF articles)
  bootstrap();

  if (httpProxy) {
    core.info(`Using HTTP proxy ${httpProxy}`);
    (global as any).GLOBAL_AGENT.HTTP_PROXY = httpProxy;
  }

  if (httpsProxy) {
    core.info(`Using HTTPS proxy ${httpsProxy}`);
    (global as any).GLOBAL_AGENT.HTTPS_PROXY = httpsProxy;
  }

  proxyConfig = { httpProxy, httpsProxy };
  return proxyConfig;
}

// Octokit uses fetch() (undici) which is not affected by global-agent,
// so it needs a fetch implementation bound to a proxy dispatcher
export function getProxyFetch(): typeof fetch | undefined {
  if (!proxyConfig) {
    return undefined;
  }

  const { httpProxy, httpsProxy } = proxyConfig;
  const httpAgent = httpProxy ? new ProxyAgent(httpProxy) : undefined;
  const httpsAgent = httpsProxy ? new ProxyAgent(httpsProxy) : undefined;

  return ((input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input.url ?? input.href);
    const dispatcher = url.protocol === "http:" ? httpAgent : httpsAgent;
    return dispatcher ? undiciFetch(input, { ...init, dispatcher }) : undiciFetch(input, init);
  }) as unknown as typeof fetch;
}
