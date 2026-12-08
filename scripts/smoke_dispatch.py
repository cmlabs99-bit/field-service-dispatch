import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

base_url = sys.argv[1].rstrip("/")


def send(method, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    http_request = Request(base_url + path, data=data, headers=headers, method=method)

    try:
        with urlopen(http_request, timeout=10) as response:
            status, body = response.status, response.read()
    except HTTPError as error:
        with error:
            status, body = error.code, error.read()

    return status, body


def request(method, path, expected_status, payload=None):
    status, body = send(method, path, payload)
    assert (
        status == expected_status
    ), f"{method} {path}: expected {expected_status}, got {status}: {body!r}"
    return json.loads(body) if body else None


def create_job(title):
    job = request("POST", "/api/jobs", 201, {"title": title, "site": "CI Test Site"})
    return f"/api/jobs/{job['id']}"


technicians = request("GET", "/api/technicians", 200)
booking = {
    "technicianId": technicians[0]["id"],
    "startUtc": "2030-01-14T14:00:00Z",
    "endUtc": "2030-01-14T15:00:00Z",
}

first_job = create_job("CI booking")
second_job = create_job("CI conflicting booking")

request("POST", f"{first_job}/schedule", 204, booking)
request("POST", f"{second_job}/schedule", 409, booking)
assert request("GET", second_job, 200)["technicianId"] is None

request("PATCH", f"{first_job}/status", 409, {"status": "Completed"})
request("PATCH", f"{first_job}/status", 204, {"status": "In Progress"})
started = request("GET", first_job, 200)
assert started["status"] == "In Progress" and started["startedAtUtc"]
assert started["completedAtUtc"] is None

request("PATCH", f"{first_job}/status", 204, {"status": "Completed"})
completed = request("GET", first_job, 200)
assert completed["status"] == "Completed"
assert completed["startedAtUtc"] == started["startedAtUtc"]
assert completed["completedAtUtc"]
assert completed["technicianId"] == booking["technicianId"]

print("PASS: booking conflict, status transitions, and execution timestamps")


competing_jobs = [create_job("Concurrent A"), create_job("Concurrent B")]
competing_booking = {
    **booking,
    "startUtc": "2030-01-15T14:00:00Z",
    "endUtc": "2030-01-15T15:00:00Z",
}
ready = Barrier(2)


def attempt_booking(job_path):
    ready.wait(timeout=5)
    return send("POST", f"{job_path}/schedule", competing_booking)


with ThreadPoolExecutor(max_workers=2) as pool:
    outcomes = list(pool.map(attempt_booking, competing_jobs))

assert sorted(status for status, _ in outcomes) == [204, 409], outcomes

for job_path, (status, body) in zip(competing_jobs, outcomes):
    job = request("GET", job_path, 200)

    if status == 204:
        assert job["status"] == "Scheduled", job
        assert job["technicianId"] == competing_booking["technicianId"], job
    else:
        assert json.loads(body)["message"] == (
            "This technician already has a booking during that time."
        ), body
        assert job["status"] == "Unscheduled" and job["technicianId"] is None, job

print("PASS: parallel booking requests left exactly one saved booking")
