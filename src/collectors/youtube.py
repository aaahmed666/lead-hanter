"""تعليقات YouTube العامة عبر YouTube Data API v3."""
import logging
from collections.abc import Iterator
from datetime import datetime, timedelta, timezone

from ..http import RequestFailed, request_json
from ..models import Lead
from .base import Collector

log = logging.getLogger(__name__)

API = "https://www.googleapis.com/youtube/v3"
# أخطاء تخص فيديو واحدًا؛ غيرها (مثل نفاد الحصة) يوقف المصدر
VIDEO_ERRORS = {"commentsDisabled", "forbidden", "videoNotFound", "processingFailure"}


class YouTubeCollector(Collector):
    name = "youtube"

    def missing_requirement(self) -> str | None:
        return None if self.secrets.youtube_api_key else "YOUTUBE_API_KEY غير موجود في .env"

    def collect(self) -> Iterator[Lead]:
        cutoff = datetime.now(timezone.utc) - timedelta(days=self.config["max_age_days"])
        seen: set[str] = set()
        for keyword in self.config.get("youtube_keywords", self.config["keywords"]):
            if self.out_of_time():
                return
            self.query_status[keyword] = "failed"
            videos = self._search(keyword)
            self.query_status[keyword] = "ok"
            for video_id in videos:
                if self.out_of_time():
                    return
                if video_id not in seen:
                    seen.add(video_id)
                    for lead in self._comments(video_id, cutoff):
                        lead.query = keyword
                        yield lead

    def _get(self, resource: str, params: dict) -> dict:
        return request_json("GET", f"{API}/{resource}", params=params,
                            headers={"X-Goog-Api-Key": self.secrets.youtube_api_key})

    def _search(self, keyword: str) -> list[str]:
        data = self._get("search", {
            "part": "snippet", "type": "video", "q": keyword, "order": "relevance",
            "regionCode": self.settings["region"], "relevanceLanguage": self.settings["language"],
            "maxResults": self.settings["videos_per_keyword"]})
        return [item["id"]["videoId"] for item in data.get("items", []) if item["id"].get("videoId")]

    def _comments(self, video_id: str, cutoff: datetime) -> Iterator[Lead]:
        try:
            data = self._get("commentThreads", {
                "part": "snippet", "videoId": video_id, "order": "time",
                "textFormat": "plainText", "maxResults": self.settings["comments_per_video"]})
        except RequestFailed as exc:
            if exc.status is None or exc.status >= 500 or exc.reason in VIDEO_ERRORS:
                log.info("تخطي الفيديو %s: %s", video_id, exc)
                return
            raise
        for item in data.get("items", []):
            comment = item["snippet"]["topLevelComment"]
            snippet = comment["snippet"]
            published = snippet["publishedAt"]
            if datetime.fromisoformat(published) < cutoff:
                continue
            # author_hint يُترك فارغًا: YouTube يعيد معرّف الحساب (@handle) لا اسمًا عامًا
            yield Lead(platform="youtube", text=snippet["textDisplay"], published_at=published,
                       author=(snippet.get("authorChannelId") or {}).get("value"),
                       url=f"https://www.youtube.com/watch?v={video_id}&lc={comment['id']}")
