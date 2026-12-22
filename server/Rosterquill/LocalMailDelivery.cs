using System.Net.Mail;
using System.Net;

namespace Rosterquill;

public sealed class LocalMailDelivery(IConfiguration configuration, IWebHostEnvironment environment)
{
    public string? InboxUrl
    {
        get
        {
            var value = configuration["Email:InboxUrl"];
            return Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.IsLoopback &&
                uri.Scheme is "http" or "https" ? uri.AbsoluteUri : null;
        }
    }

    public async Task SendCodeAsync(string email, string code)
    {
        using var message = new MailMessage(new MailAddress("no-reply@rosterquill.test", "Rosterquill"), new MailAddress(email))
        {
            Subject = "Your Rosterquill email verification code",
            Body = $"Verification code: {code}\n\nEnter this six-digit code in Rosterquill. It expires in 10 minutes and can be used once. A replacement code invalidates the previous code.\n\nIf you did not request verification, ignore this message.",
            IsBodyHtml = false,
        };
        using var client = new SmtpClient();
        var transport = configuration["Email:Transport"] ?? "Pickup";
        if (transport.Equals("Smtp", StringComparison.OrdinalIgnoreCase))
        {
            var host = configuration["Email:SmtpHost"] ?? "127.0.0.1";
            // This semester project uses a private, local SMTP capture inbox.
            if (host is not ("localhost" or "mailpit") &&
                (!IPAddress.TryParse(host, out var address) || !IPAddress.IsLoopback(address)))
                throw new InvalidOperationException("Configure a loopback or private Mailpit SMTP host.");
            client.Host = host;
            client.Port = configuration.GetValue("Email:SmtpPort", 1025);
            client.DeliveryMethod = SmtpDeliveryMethod.Network;
            client.UseDefaultCredentials = false;
        }
        else if (transport.Equals("Pickup", StringComparison.OrdinalIgnoreCase))
        {
            var directory = Path.GetFullPath(configuration["Email:PickupDirectory"] ??
                Path.Combine(environment.ContentRootPath, "../../.local/mailbox"));
            Directory.CreateDirectory(directory);
            client.DeliveryMethod = SmtpDeliveryMethod.SpecifiedPickupDirectory;
            client.PickupDirectoryLocation = directory;
        }
        else throw new InvalidOperationException("Email:Transport must be Pickup or Smtp.");
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(8));
        await client.SendMailAsync(message, timeout.Token);
    }
}
