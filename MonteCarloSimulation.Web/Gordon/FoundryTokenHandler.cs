using System.Net.Http.Headers;
using Azure.Core;

namespace MonteCarloSimulation.Web
{
    // Signs Gordon's model calls in with Microsoft Entra: a bearer token for Foundry, from the Web App's managed identity
    // on App Service, or the signed-in Azure CLI account on a developer's machine (DefaultAzureCredential). No key exists
    // anywhere. The token is kept until a few minutes before it expires.
    public sealed class FoundryTokenHandler(TokenCredential credential) : DelegatingHandler
    {
        public const string Scope = "https://ai.azure.com/.default";
        private static readonly TimeSpan RefreshBefore = TimeSpan.FromMinutes(5);

        private readonly SemaphoreSlim _gate = new(1, 1);
        private AccessToken? _token;

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var token = await TokenAsync(cancellationToken);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);
            return await base.SendAsync(request, cancellationToken);
        }

        private async Task<AccessToken> TokenAsync(CancellationToken cancellationToken)
        {
            if (_token is { } cached && cached.ExpiresOn - RefreshBefore > DateTimeOffset.UtcNow) return cached;
            await _gate.WaitAsync(cancellationToken);
            try
            {
                if (_token is { } again && again.ExpiresOn - RefreshBefore > DateTimeOffset.UtcNow) return again;
                var fresh = await credential.GetTokenAsync(new TokenRequestContext([Scope]), cancellationToken);
                _token = fresh;
                return fresh;
            }
            finally
            {
                _gate.Release();
            }
        }
    }
}
