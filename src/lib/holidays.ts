export type HolidayType = "holiday" | "adjusttowork";

export type Holiday = {
  date: string;
  type: HolidayType;
  holidayname: string;
  highway_free: boolean;
};

export type HolidayStats = {
  holidayDays: number;
  highwayFreeDays: number;
};

export function getHolidayStats(holidays: Holiday[]): HolidayStats {
  const restDays = holidays.filter(item => item.type === "holiday");
  return {
    holidayDays: restDays.length,
    highwayFreeDays: restDays.filter(item => item.highway_free).length,
  };
}
