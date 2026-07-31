import { webhookCallback } from "https://deno.land/x/grammy@v1.9.0/mod.ts";
// You might modify this to the correct way to import your `Bot` object.
import { bot } from "./bot.ts";
import { appConfig } from "./configs/appConfig.ts";
import { DbQueries } from "./repositories/db-queries.ts";
import { constructTaggedUserName } from "./utils/constructTaggedUserName.ts";
import { tzMoment } from "./utils/tzMoment.ts";

const handleUpdate = webhookCallback(bot, "std/http");

const webhookPath = "/" + appConfig.botApiKey;
const remindPath = `/remind/${appConfig.botApiKey}`;

Deno.serve(async (req) => {
  const { pathname } = new URL(req.url);

  if (pathname === webhookPath) {
    if (req.method == "POST") {
      try {
        return await handleUpdate(req);
      } catch (err) {
        console.error(err);
      }
    }
    return new Response();
  }

  if (pathname === remindPath) {
    try {
      const currHour = tzMoment().format("ha")
      const toBeReminded = await DbQueries.getChallengesToBeReminded(currHour)
      if (!toBeReminded) {
        return new Response();
      }
      toBeReminded.forEach(async challenge => {
        const hasParticipant = challenge.participants && Object.keys(challenge.participants)?.length > 0;

        if (!hasParticipant) {
          const challengeExistText = `No existing participant for the current challenge.

To join the challenge, type /join`

          const apiUrl = `https://api.telegram.org/bot${appConfig.botApiKey}/sendMessage?chat_id=${challenge.chatId}&text=${encodeURI(challengeExistText)}&parse_mode=HTML`
          await fetch(apiUrl)
        } else {
          const todayRecord = await DbQueries.getToday(challenge.chatId)
          const usersDone = todayRecord?.participants;

          if (!todayRecord) {
            await DbQueries.createToday(challenge.chatId)
          }

          const todayText = `🚨 <b>Reminder</b> | ${challenge.name}
          
Here's the current progress for today:${Object.entries(challenge.participants).map(([participantId, participantName]) => `
- ${usersDone?.[participantId] ? `<b>${(participantName as string)?.trim()}</b> ✅` : `${constructTaggedUserName(participantName as string, participantId)} 🔘`}`).join('')}
    
<b>NOTE:</b> Once you've done the challenge for the day, simply type /done`
          const apiUrl = `https://api.telegram.org/bot${appConfig.botApiKey}/sendMessage?chat_id=${challenge.chatId}&text=${encodeURI(todayText)}&parse_mode=HTML`
          await fetch(apiUrl)
        }

      })
      return new Response("success");
    } catch (err) {
      console.error(err);
    }

    return new Response(`error - forbidden`);
  }

  if (pathname === "/") {
    return new Response("Hello world!");
  }

  return new Response("Not Found", { status: 404 });
});
