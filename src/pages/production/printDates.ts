import { useEffect, useState } from "react";

export function vietnamDay(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

// Month arithmetic uses calendar dates, independent of browser time zone and DST.
export function shiftMonth(month: string, offset: number) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function monthRange(month: string) {
  const [year, number] = month.split("-").map(Number);
  return {
    fromDate: month + "-01",
    toDate: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10),
  };
}

export function useVietnamDay() {
  const [today, setToday] = useState(() => vietnamDay());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      const day = vietnamDay();
      setToday(day);
      const midnight = Date.parse(day + "T00:00:00+07:00") + 86400000;
      timer = setTimeout(update, Math.max(100, midnight - Date.now() + 50));
    };
    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  return today;
}
