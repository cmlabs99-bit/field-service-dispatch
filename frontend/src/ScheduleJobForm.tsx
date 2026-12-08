import { useState } from "react";
import type { FormEvent } from "react";

export type Technician = { id: number; name: string };
type JobOption = { id: number; title: string };

export type SavedBooking = {
    technicianId: number;
    scheduledStartUtc: string;
    scheduledEndUtc: string;
};

type Props = {
    jobs: JobOption[];
    onScheduled: (jobId: number, booking: SavedBooking) => void;
    technicians: Technician[] | null;
    loadError: string;
};

export default function ScheduleJobForm({
    jobs,
    technicians,
    loadError,
    onScheduled,
}: Props) {
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);

    async function scheduleJob(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) return;

        const form = event.currentTarget;
        const data = new FormData(form);
        const jobId = Number(data.get("jobId"));
        const technicianId = Number(data.get("technicianId"));
        const start = new Date(`${data.get("start")}Z`);
        const end = new Date(`${data.get("end")}Z`);

        setError("");
        setMessage("");

        if (!jobId || !technicianId) {
            setError("Select a job and a technician.");
            return;
        }

        if (!(end.getTime() > start.getTime())) {
            setError("Enter valid times. End must be after start.");
            return;
        }

        const booking = {
            technicianId,
            scheduledStartUtc: start.toISOString(),
            scheduledEndUtc: end.toISOString(),
        };

        setSaving(true);

        try {
            const response = await fetch(`/api/jobs/${jobId}/schedule`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    technicianId,
                    startUtc: booking.scheduledStartUtc,
                    endUtc: booking.scheduledEndUtc,
                }),
            });

            if (response.status !== 204) {
                const problem: { message?: string } = await response
                    .json()
                    .catch(() => ({}));
                setError(problem.message ?? "Could not schedule the job.");
                return;
            }

            form.reset();
            onScheduled(jobId, booking);
            setMessage(`Job #${jobId} was scheduled.`);
        } catch {
            setError(
                "Could not confirm the booking. Refresh the job list before retrying.",
            );
        } finally {
            setSaving(false);
        }
    }

    return (
        <section>
            <h2>Schedule a job</h2>
            {loadError && <p role="alert">{loadError}</p>}
            {!loadError && technicians === null && <p>Loading technicians…</p>}
            {technicians?.length === 0 && <p>No technicians available.</p>}
            {jobs.length === 0 && <p>No jobs awaiting a booking.</p>}

            {technicians && technicians.length > 0 && jobs.length > 0 && (
                <form onSubmit={scheduleJob}>
                    <fieldset disabled={saving}>
                        <legend>Booking details</legend>
                        <label>
                            Job
                            <select name="jobId" defaultValue="" required>
                                <option value="" disabled>
                                    Choose a job
                                </option>
                                {jobs.map((job) => (
                                    <option key={job.id} value={job.id}>
                                        #{job.id} {job.title}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Technician
                            <select
                                name="technicianId"
                                defaultValue=""
                                required
                            >
                                <option value="" disabled>
                                    Choose a technician
                                </option>
                                {technicians.map((technician) => (
                                    <option
                                        key={technician.id}
                                        value={technician.id}
                                    >
                                        {technician.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Start (UTC)
                            <input
                                name="start"
                                type="datetime-local"
                                required
                            />
                        </label>
                        <label>
                            End (UTC)
                            <input name="end" type="datetime-local" required />
                        </label>
                        <button type="submit">
                            {saving ? "Scheduling…" : "Schedule job"}
                        </button>
                    </fieldset>
                </form>
            )}

            {error && <p role="alert">{error}</p>}
            <p role="status">{message}</p>
        </section>
    );
}
