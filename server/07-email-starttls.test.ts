import { afterAll, beforeAll, describe, expect, it } from "vitest";
import net from "node:net";
import tls from "node:tls";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { incidentSmtpOptions } from "../ops/notify-incident.mjs";

let temporaryRoot: string;
let key: Buffer;
let cert: Buffer;
beforeAll(() => {
  temporaryRoot = mkdtempSync(join(tmpdir(), "07-starttls-"));
  // Ephemeral synthetic laboratory certificate: private key is deleted, never copied to evidence.
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(temporaryRoot, "key.pem"), "-out", join(temporaryRoot, "cert.pem"), "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1,DNS:localhost"], { stdio: "ignore" });
  key = readFileSync(join(temporaryRoot, "key.pem"));
  cert = readFileSync(join(temporaryRoot, "cert.pem"));
});
afterAll(() => { if (temporaryRoot) rmSync(temporaryRoot, { recursive: true, force: true }); });

async function laboratoryRelay(mode: "no-starttls" | "starttls") {
  const commands: string[] = [];
  let authenticatedOnTls = false;
  const sockets = new Set<net.Socket>();
  const context = mode === "starttls" ? tls.createSecureContext({ key, cert, minVersion: "TLSv1.2" }) : undefined;
  const server = net.createServer(socket => {
    sockets.add(socket); socket.on("close", () => sockets.delete(socket)); socket.on("error", () => {});
    socket.write("220 localhost synthetic-laboratory\r\n");
    const handle = (active: net.Socket, encrypted: boolean) => {
      let pending = "";
      const listener = (chunk: Buffer) => {
        pending += chunk.toString();
        while (pending.includes("\r\n")) {
          const position = pending.indexOf("\r\n");
          const line = pending.slice(0, position); pending = pending.slice(position + 2);
          const command = line.split(" ")[0].toUpperCase();
          // Record verbs only: never persist AUTH credentials, recipients or payloads.
          commands.push(command);
          if (command === "EHLO" || command === "HELO") {
            if (encrypted) active.write("250-localhost\r\n250 AUTH PLAIN\r\n");
            else if (mode === "starttls") active.write("250-localhost\r\n250 STARTTLS\r\n");
            else active.write("250-localhost\r\n250 AUTH PLAIN\r\n");
          } else if (command === "STARTTLS" && mode === "starttls") {
            active.write("220 Upgrade to TLS\r\n");
            active.removeListener("data", listener);
            const secured = new tls.TLSSocket(active, { isServer: true, secureContext: context });
            sockets.add(secured); secured.on("close", () => sockets.delete(secured)); secured.on("error", () => {});
            handle(secured, true); return;
          } else if (command === "STARTTLS") {
            active.write("502 STARTTLS unavailable\r\n");
          } else if (command === "AUTH") {
            authenticatedOnTls = encrypted;
            active.write(encrypted ? "235 Authentication successful\r\n" : "538 Encryption required\r\n");
          } else if (command === "QUIT") {
            active.end("221 Bye\r\n");
          } else {
            // The drill must never issue MAIL/RCPT/DATA; explicitly refuse them if it does.
            active.write("550 No message submission in laboratory\r\n");
          }
        }
      };
      active.on("data", listener);
    };
    handle(socket, false);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as net.AddressInfo).port;
  return {
    commands,
    get authenticatedOnTls() { return authenticatedOnTls; },
    port,
    async close() { for (const socket of sockets) socket.destroy(); await new Promise<void>(resolve => server.close(() => resolve())); },
  };
}

function laboratoryOptions(port: number, trustCertificate = false): SMTPTransport.Options {
  const policy = incidentSmtpOptions({ STAND_RUNTIME_MODE: "corporate", SMTP_HOST: "127.0.0.1", SMTP_USER: "synthetic-user", SMTP_PASS: "synthetic-password", SMTP_FROM: "synthetic-relay@example.invalid" });
  // Only the laboratory port is overridden; production policy requires 587.
  return { ...policy, port, connectionTimeout: 2000, greetingTimeout: 2000, socketTimeout: 2000, tls: { ...policy.tls, ...(trustCertificate ? { ca: cert } : {}) } };
}
function proveNoMessage(commands: string[]) { for (const verb of ["MAIL", "RCPT", "DATA"]) expect(commands).not.toContain(verb); }

describe("07 STARTTLS loopback drills: verify only, no emails sent", () => {
  it("rejects a relay without STARTTLS before AUTH or message submission", async () => {
    const relay = await laboratoryRelay("no-starttls");
    const transporter = nodemailer.createTransport(laboratoryOptions(relay.port));
    try {
      await expect(transporter.verify()).rejects.toMatchObject({ code: "ETLS" });
      expect(relay.commands).toContain("STARTTLS"); expect(relay.commands).not.toContain("AUTH"); proveNoMessage(relay.commands);
      console.log(`[07-email-drill] no-STARTTLS: rejected; command verbs=${relay.commands.join(",")}; no AUTH/MAIL/RCPT/DATA`);
    } finally { transporter.close(); await relay.close(); }
  });
  it("rejects an untrusted certificate; does not authenticate or submit a message", async () => {
    const relay = await laboratoryRelay("starttls");
    const transporter = nodemailer.createTransport(laboratoryOptions(relay.port));
    try {
      await expect(transporter.verify()).rejects.toBeDefined();
      expect(relay.commands).toContain("STARTTLS"); expect(relay.commands).not.toContain("AUTH"); proveNoMessage(relay.commands);
      console.log(`[07-email-drill] untrusted certificate: rejected; command verbs=${relay.commands.join(",")}; no AUTH/MAIL/RCPT/DATA`);
    } finally { transporter.close(); await relay.close(); }
  });
  it("negotiates trusted STARTTLS and authenticates only inside TLS without sending", async () => {
    const relay = await laboratoryRelay("starttls");
    const transporter = nodemailer.createTransport(laboratoryOptions(relay.port, true));
    try {
      expect(await transporter.verify()).toBe(true);
      expect(relay.authenticatedOnTls).toBe(true); expect(relay.commands).toContain("AUTH"); proveNoMessage(relay.commands);
      console.log(`[07-email-drill] trusted STARTTLS: verified; AUTH encrypted=true; command verbs=${relay.commands.join(",")}; no MAIL/RCPT/DATA`);
    } finally { transporter.close(); await relay.close(); }
  });
});
