import { memo } from "react";
import {
  BatteryCharging,
  BatteryMedium,
  Cpu,
  HardDrive,
  MemoryStick,
  Timer,
  Wifi,
} from "lucide-react";
import { formatGB, formatUptime, osLabel } from "../lib/format";
import type { Stats } from "../lib/types";

interface SystemPanelProps {
  stats: Stats;
}

const formatNetSpeed = (bytesPerSec: number): string => {
  if (bytesPerSec >= 1024 ** 3) {
    return `${(bytesPerSec / 1024 ** 3).toFixed(1)} GB/s`;
  }
  if (bytesPerSec >= 1024 ** 2) {
    return `${(bytesPerSec / 1024 ** 2).toFixed(1)} MB/s`;
  }
  if (bytesPerSec >= 1024) {
    return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  }
  return `${bytesPerSec} B/s`;
};

function SystemPanelInner({ stats }: SystemPanelProps) {
  const memoryPercent =
    stats.memoryTotal > 0
      ? Math.round((stats.memoryUsed / stats.memoryTotal) * 100)
      : 0;
  const cpu = Math.min(100, Math.max(0, Math.round(stats.cpu)));

  return (
    <div className="system">
      <div className="stat-grid">
        <div className="stat stat--compact">
          <div className="stat-row">
            <div className="stat-label">
              <Cpu size={10} /> CPU
            </div>
            <div className="stat-value">{cpu}%</div>
          </div>
          <div className="meter">
            <i style={{ width: `${cpu}%` }} />
          </div>
        </div>

        <div className="stat stat--compact">
          <div className="stat-row">
            <div className="stat-label">
              <MemoryStick size={10} /> Memory
            </div>
            <div className="stat-value">{formatGB(stats.memoryUsed)}</div>
          </div>
          <div className="stat-sub">
            of {formatGB(stats.memoryTotal)} · {memoryPercent}%
          </div>
          <div className="meter">
            <i style={{ width: `${memoryPercent}%` }} />
          </div>
        </div>

        <div className="stat stat--compact">
          <div className="stat-row">
            <div className="stat-label">
              {stats.charging ? (
                <BatteryCharging size={10} />
              ) : (
                <BatteryMedium size={10} />
              )}
              Battery
            </div>
            <div className="stat-value">
              {stats.battery === null ? "AC" : `${stats.battery}%`}
            </div>
          </div>
          <div className="stat-sub">
            {stats.battery === null
              ? "Plugged in"
              : stats.charging
                ? "Charging"
                : "On battery"}
          </div>
        </div>

        <div className="stat stat--compact">
          <div className="stat-row">
            <div className="stat-label">
              <Timer size={10} /> Uptime
            </div>
            <div className="stat-value">{formatUptime(stats.uptimeSecs)}</div>
          </div>
          <div className="stat-sub">since last boot</div>
        </div>

        {stats.gpuName && (
          <div className="stat stat--compact">
            <div className="stat-row">
              <div className="stat-label">
                <HardDrive size={10} /> GPU
              </div>
              <div className="stat-value">
                {stats.gpuUsage !== null ? `${Math.round(stats.gpuUsage)}%` : "—"}
              </div>
            </div>
            <div className="stat-sub">{stats.gpuName}</div>
            {stats.gpuMemoryTotal && stats.gpuMemoryUsed && stats.gpuMemoryTotal > 0 && (
              <>
                <div className="stat-sub">
                  {formatGB(stats.gpuMemoryUsed)} / {formatGB(stats.gpuMemoryTotal)}
                </div>
                <div className="meter">
                  <i
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (stats.gpuMemoryUsed! / stats.gpuMemoryTotal!) * 100
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {(stats.netDown !== null || stats.netUp !== null) && (
          <div className="stat stat--compact">
            <div className="stat-row">
              <div className="stat-label">
                <Wifi size={10} /> Network
              </div>
              <div className="stat-value">
                {stats.netDown !== null
                  ? `${formatNetSpeed(stats.netDown)}↓`
                  : "—"}
              </div>
            </div>
            <div className="stat-row">
              <div className="stat-label" style={{ visibility: "hidden" }}>
                <Wifi size={10} />
              </div>
              <div className="stat-value" style={{ fontSize: "12px" }}>
                {stats.netUp !== null
                  ? `${formatNetSpeed(stats.netUp)}↑`
                  : "—"}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="os-line">
        <span>{osLabel(stats.os)}</span>
        <span className="live">
          <i /> live
        </span>
      </div>
    </div>
  );
}

export const SystemPanel = memo(SystemPanelInner);
