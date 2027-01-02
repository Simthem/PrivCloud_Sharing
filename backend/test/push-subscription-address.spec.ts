import "reflect-metadata";
import assert from "node:assert/strict";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { PushSubscriptionDto } from "src/push/dto/pushSubscription.dto";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("push subscription address");

const accepted = async (endpoint: string) =>
  (
    await validate(
      plainToInstance(PushSubscriptionDto, {
        endpoint,
        p256dh: "p".repeat(87),
        auth: "a".repeat(22),
      }),
    )
  ).length === 0;

testCase("the push services of the browsers are accepted", async () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/abc:APA91b_-x",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAAA",
    "https://web.push.apple.com/QGuXb",
    "https://wns2-par02p.notify.windows.com/w/?token=BQYAAAB%2fx",
  ])
    assert.equal(await accepted(endpoint), true, endpoint);
});

testCase("an internal address is refused", async () => {
  for (const endpoint of [
    "https://10.0.0.5/x",
    "https://10.0.0.5:8443/x",
    "https://user@10.0.0.5/x",
    "https://[::1]/x",
    "https://[::ffff:10.0.0.1]:8443/x",
    "https://localhost/x",
    "https://2130706433/x",
    "http://fcm.googleapis.com/x",
    "fcm.googleapis.com/x",
  ])
    assert.equal(await accepted(endpoint), false, endpoint);
});

void run();
