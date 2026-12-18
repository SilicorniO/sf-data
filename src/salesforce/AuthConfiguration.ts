// src/salesforce/AuthConfiguration.ts
//
// Selects the Salesforce authentication mode from a set of environment variables.
// Shared by the pipeline CLI (process.env, already merged with .env by dotenv) and the
// UI daemon (the daemon folder's .env overlaid by process.env), so both resolve the
// same credentials in the same order.
import { SalesforceAuthenticator } from './SalesforceAuthenticator';

export class SalesforceAuthenticationConfigurationError extends Error {}

/**
 * Configures {@link SalesforceAuthenticator} from env credentials, in order: bearer token,
 * client credentials, then (only when `required`) the Salesforce CLI default org.
 * Returns a human-readable description of the selected mode.
 */
export function configureFromEnv(env: NodeJS.ProcessEnv, required: boolean): string {
  if (env.SF_ACCESS_TOKEN) {
    if (!env.SF_INSTANCE_URL) {
      throw new SalesforceAuthenticationConfigurationError(
        'SF_INSTANCE_URL is required when using SF_ACCESS_TOKEN.'
      );
    }
    SalesforceAuthenticator.setBearerTokenParams(env.SF_ACCESS_TOKEN, env.SF_INSTANCE_URL);
    return 'bearer token from environment';
  }
  if (env.SF_CLIENT_ID || env.SF_CLIENT_SECRET || env.SF_INSTANCE_URL) {
    if (!env.SF_CLIENT_ID || !env.SF_CLIENT_SECRET || !env.SF_INSTANCE_URL) {
      throw new SalesforceAuthenticationConfigurationError(
        'SF_CLIENT_ID, SF_CLIENT_SECRET, and SF_INSTANCE_URL must be provided together.'
      );
    }
    SalesforceAuthenticator.setClientCredentialsParams(
      env.SF_CLIENT_ID,
      env.SF_CLIENT_SECRET,
      env.SF_INSTANCE_URL
    );
    return 'client credentials from environment';
  }
  if (required) {
    SalesforceAuthenticator.setSfCliParams();
    return 'Salesforce CLI active org (environment credentials not found)';
  }
  return 'not required (transform-only pipeline)';
}
