# Ads API by stark AI user guide

Inspect campaigns and reports in a connected OpenAI Ads account. The tools can also prepare supported changes for explicit authorization.

## Install with ChatGPT

You need an Ads account with an account-scoped Advertiser API key issued in Ads Manager. Open [Ads API by stark AI](https://chatgpt.com/plugins/plugin_asdk_app_6b1b3686df2c819187ee2e36b79d1050) in ChatGPT and use the account connection flow. See [listing and connection information](../../../docs/listing/openai/stark-ai-ads.md). Keep the key in the connection form.

### Connect an account

1. Install the plugin from the approved distribution for your workspace or account.
2. Complete its connection flow. ChatGPT uses OAuth to connect to the plugin operator's service; the service uses the Advertiser API key to access OpenAI Ads.
3. Enter the account-scoped **Advertiser API key from Ads Manager Settings** only on the protected connection page. A regular OpenAI Platform API key does not provide this access. Never paste the key into a chat, tool argument, repository or support ticket.
4. Review the verified account, requested scopes and consent. Choose whether to permit writes. Connecting an account does not itself authorize a campaign change or advertising spend.
5. Start a new chat and describe the task. The skill selects Inspect, Prepare or Apply from the requested outcome and the available tools.

The current tool schemas define the supported operations. OpenAI retains control over Ads account access and feature enablement. Unsupported features, denied access and unverified outcomes are reported rather than bypassed. Credential-producing operations use the protected browser handoff instead of returning new secrets to the model.

### First task

Ask “Which Ads account is connected? Summarize its campaigns without making changes.” Confirm that the returned account matches the intended one before requesting any operations.

## Update or remove

Manage the plugin from ChatGPT and disconnect or revoke the dedicated key when access is no longer needed. For account access problems, check that Ads Manager issued the key for the intended account. See the [privacy policy](../../../docs/listing/openai/stark-ai-ads.md#privacy), [terms](../../../docs/listing/openai/stark-ai-ads.md#terms) and [support](../../../docs/listing/openai/stark-ai-ads.md#support).
