"""Generate the sample PDFs in backend/sample_docs/.

The content is fictional and written for this project. Run with:
    python scripts/make_sample_docs.py
"""

from __future__ import annotations

from pathlib import Path

from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer

OUT = Path(__file__).resolve().parent.parent / "sample_docs"

styles = getSampleStyleSheet()
TITLE = ParagraphStyle("t", parent=styles["Title"], fontSize=22, spaceAfter=6)
SUB = ParagraphStyle("s", parent=styles["Normal"], fontSize=10, textColor="#666666", spaceAfter=18)
H = ParagraphStyle("h", parent=styles["Heading2"], fontSize=13, spaceBefore=12, spaceAfter=6)
P = ParagraphStyle("p", parent=styles["BodyText"], fontSize=10.5, leading=15, spaceAfter=7)


def build(filename: str, title: str, subtitle: str, pages: list[list[tuple[str, list[str]]]]) -> None:
    story = [Paragraph(title, TITLE), Paragraph(subtitle, SUB)]
    for i, sections in enumerate(pages):
        if i:
            story.append(PageBreak())
        for heading, paragraphs in sections:
            story.append(Paragraph(heading, H))
            story += [Paragraph(p, P) for p in paragraphs]
        story.append(Spacer(1, 0.2 * inch))

    def footer(canvas, doc):
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor("#888888")
        canvas.drawString(inch, 0.6 * inch, title)
        canvas.drawRightString(LETTER[0] - inch, 0.6 * inch, f"Page {doc.page}")

    SimpleDocTemplate(
        str(OUT / filename), pagesize=LETTER, title=title, author="DocChat sample",
        leftMargin=inch, rightMargin=inch, topMargin=0.9 * inch, bottomMargin=0.9 * inch,
    ).build(story, onFirstPage=footer, onLaterPages=footer)


HANDBOOK = [
    [
        ("Welcome to Northwind Labs", [
            "This handbook explains how we work, what we offer, and what we expect from each other. It applies to all full-time employees in Canada and the United States. Contractors should check their agreement, since some policies here do not apply to them.",
            "If anything in this handbook is unclear, ask your manager or email the People team at people@northwind.example. Policies are reviewed every January and the latest version always lives on the internal wiki.",
        ]),
        ("Working hours and core hours", [
            "Northwind is a flexible company. You can plan your own schedule as long as you are available during core hours, which are 11:00 a.m. to 3:00 p.m. in your local time zone, Monday to Friday. Most meetings are scheduled inside core hours.",
            "Full-time employees are expected to work about 40 hours per week. If you regularly need to work much more than that to keep up, talk to your manager so the workload can be adjusted.",
        ]),
        ("Remote work", [
            "Employees can work fully remote, fully in the office, or a mix of both. Remote employees must have a reliable internet connection of at least 25 Mbps and a quiet place to take calls.",
            "Each new employee receives a one-time home office stipend of $750 to buy a desk, chair, monitor or other equipment. Receipts must be submitted within 90 days of your start date. After that, an annual equipment refresh budget of $300 is available every January.",
            "You may work from another country for up to 30 days per calendar year. Longer stays need written approval from the People team because of tax and immigration rules.",
        ]),
    ],
    [
        ("Paid time off", [
            "Full-time employees receive 20 days of paid vacation per year, accrued monthly at 1.67 days per month. Up to 5 unused vacation days can be carried over into the next calendar year; anything beyond that is forfeited on December 31.",
            "Vacation requests of three days or more should be submitted in the HR portal at least two weeks in advance. Requests of one or two days need only a few days of notice. Your manager approves all requests.",
            "In addition to vacation, everyone gets 10 paid sick days per year. Sick days do not carry over and do not need a doctor's note unless you are away for more than five consecutive days.",
        ]),
        ("Holidays and company shutdown", [
            "Northwind observes the public holidays of the country you live in. In addition, the whole company shuts down between December 24 and January 1. Shutdown days are paid and do not count against your vacation.",
        ]),
        ("Parental leave", [
            "Employees who have worked at Northwind for at least six months are eligible for parental leave. Birthing parents receive 16 weeks of fully paid leave and non-birthing parents receive 12 weeks of fully paid leave. Leave can be taken any time within the first year after a birth or adoption.",
        ]),
    ],
    [
        ("Expenses and reimbursement", [
            "Business expenses are reimbursed when they are reasonable, necessary for your work, and approved in advance by your manager when they exceed $200.",
            "Submit expenses in the Expensify app within 30 days of the purchase, with a photo of the receipt. Reimbursements are paid with the next payroll after approval, usually within two weeks.",
            "For travel, book economy class flights for trips under six hours. Hotel costs should stay under $250 per night in most cities and under $350 per night in high-cost cities such as New York, San Francisco and Toronto. The meal allowance while travelling is $75 per day.",
        ]),
        ("Learning budget", [
            "Every employee has an annual learning budget of $1,500 for courses, books, certifications and conferences related to their role. Unused learning budget does not roll over. Conference travel is paid from the travel budget, not the learning budget.",
        ]),
        ("Benefits", [
            "Health, dental and vision coverage starts on your first day. Northwind pays 100% of premiums for employees and 80% for dependants. The retirement plan matches contributions up to 4% of base salary after three months of employment.",
            "The wellness allowance of $50 per month can be used for gym memberships, fitness classes, therapy or meditation apps.",
        ]),
    ],
    [
        ("Equipment and security", [
            "All employees receive a company laptop. Laptops must have full-disk encryption enabled and must lock automatically after 5 minutes of inactivity. Never share your password or leave your laptop unattended in a public place.",
            "Report a lost or stolen device to security@northwind.example within 24 hours so it can be wiped remotely. Multi-factor authentication is required for every company account.",
        ]),
        ("Performance reviews", [
            "Performance reviews happen twice a year, in June and December. Each review includes a self-assessment, feedback from two peers, and a conversation with your manager about goals for the next six months. Salary adjustments are made once a year after the December review.",
        ]),
        ("Leaving Northwind", [
            "We ask for two weeks of notice when you resign, or four weeks for people managers. Your company laptop and any other equipment must be returned within 10 days of your last day; a prepaid shipping label will be sent to remote employees.",
        ]),
    ],
]

THERMOSTAT = [
    [
        ("About your Aurora T3", [
            "The Aurora T3 is a smart thermostat that learns your schedule and adjusts heating and cooling automatically. It works with most 24 V heating and cooling systems, including furnaces, boilers, central air conditioners and heat pumps. It is not compatible with 120 V or 240 V electric baseboard heaters.",
            "In the box you will find the thermostat display, a base plate, a trim plate, wire labels, four screws with wall anchors, and a power adapter (C-wire adapter) for systems without a common wire.",
        ]),
        ("Before you install", [
            "Turn off power to your heating and cooling system at the circuit breaker before removing your old thermostat. Take a photo of the existing wiring and label each wire with the stickers provided. Installation takes about 30 minutes.",
            "The Aurora T3 needs continuous power. If your old thermostat has no wire connected to the C terminal, install the included C-wire adapter at your furnace control board first.",
        ]),
    ],
    [
        ("Installing the thermostat", [
            "Mount the base plate on the wall with the included screws, using the built-in bubble level to keep it straight. Connect each labelled wire to the matching terminal: R or Rh for power, C for common, W1 for heat, Y1 for cooling, and G for the fan. Push each wire in until the terminal button pops up.",
            "Snap the display onto the base plate and turn the power back on at the breaker. The display shows the Aurora logo and starts the setup assistant within about one minute.",
        ]),
        ("Connecting to Wi-Fi", [
            "The Aurora T3 supports 2.4 GHz Wi-Fi networks only; it cannot connect to 5 GHz networks. During setup, select your network on the display and enter the password with the touch keyboard.",
            "Next, install the Aurora Home app on your phone and tap Add Device. Scan the QR code shown on the thermostat to link it to your account. If the code expires, tap the display to generate a new one.",
        ]),
    ],
    [
        ("Schedules and Eco mode", [
            "For the first seven days, the thermostat learns from the temperatures you set and builds a schedule automatically. You can edit the schedule at any time in the app under Settings, Schedule.",
            "Eco mode lowers the heating target to 17 °C (62 °F) and raises the cooling target to 27 °C (80 °F) when nobody is home. The thermostat detects that you are away using your phone's location, or after two hours without movement near the display.",
        ]),
        ("Resetting the thermostat", [
            "To restart the thermostat, press and hold the display for 10 seconds until the screen goes dark. To perform a factory reset, which erases all settings and schedules, open Settings, Reset, Factory reset on the display and confirm twice.",
        ]),
    ],
    [
        ("Troubleshooting and error codes", [
            "E1, no power: the thermostat is not receiving 24 V power. Check the circuit breaker and make sure the C wire is connected at both ends.",
            "E2, Wi-Fi disconnected: the thermostat lost its connection. Check that your router is broadcasting a 2.4 GHz network and move the router closer if the signal is weak.",
            "E3, temperature sensor fault: the internal sensor is reporting impossible values. Restart the thermostat; if the error returns, contact support for a replacement.",
            "E4, short cycling detected: the system is turning on and off more than six times per hour. Check that your air filter is clean and that the thermostat is not mounted near a heat source such as a lamp, oven or sunny window.",
            "E5, wiring error: the thermostat detected a wire on a terminal that does not match your system. Turn off power and check your wiring against the photo you took during installation.",
        ]),
        ("Warranty and support", [
            "The Aurora T3 has a two-year limited warranty that covers defects in materials and workmanship. The warranty does not cover damage from incorrect installation, power surges or water. To make a claim, contact support at help@aurora-home.example with your serial number, which is printed on the back of the display.",
        ]),
    ],
]

KAFKA = [
    [
        ("Purpose of this runbook", [
            "This runbook describes how the platform team operates the orders Kafka cluster at Halcyon Commerce. It covers normal operations, routine maintenance and incident response. On-call engineers should read it during their first week and keep it open during incidents.",
            "The production cluster has six brokers spread across three availability zones, running Kafka in KRaft mode with three dedicated controller nodes. All topics use a replication factor of 3 and min.insync.replicas of 2, so the cluster tolerates the loss of one broker without losing acknowledged writes.",
        ]),
        ("Topic conventions", [
            "Topic names follow the pattern domain.entity.event, for example orders.order.created and payments.payment.captured. New topics are created through the platform Terraform repository, never by hand, so that configuration stays reviewed and versioned.",
            "Default retention is 7 days. Topics that feed the data warehouse keep data for 30 days. Compacted topics, such as customers.customer.snapshot, keep the latest value for each key indefinitely.",
        ]),
    ],
    [
        ("Monitoring and alerts", [
            "The most important health signal is consumer lag: the number of messages produced to a partition that a consumer group has not yet processed. Lag is shown on the Kafka Overview dashboard in Grafana.",
            "A warning alert fires when consumer lag for any group stays above 10,000 messages for 10 minutes. A critical page fires when lag exceeds 100,000 messages or when under-replicated partitions are above zero for more than 5 minutes.",
            "Other key metrics are request latency at the 99th percentile, which should stay under 50 ms for produce requests, disk usage per broker, which should stay under 70%, and the active controller count, which must always be exactly 1.",
        ]),
        ("Responding to high consumer lag", [
            "First, check whether the consumer group is still running and how many members it has, using kafka-consumer-groups --describe --group with the group name. If members are missing, check the service's pods for crashes or out-of-memory restarts.",
            "If all consumers are running but lag keeps growing, the service cannot keep up with the incoming rate. Scale the consumer deployment up, but never beyond the number of partitions in the topic, because extra consumers in a group sit idle.",
            "If one partition has much higher lag than the others, look for a poison message: a record the consumer fails to process and retries forever. Move it to the dead-letter topic using the consumer's skip tool, then open a bug for the owning team.",
        ]),
    ],
    [
        ("Rebalancing and rolling restarts", [
            "Restart brokers one at a time during a rolling restart. Before moving to the next broker, wait until under-replicated partitions return to zero. A full rolling restart of six brokers usually takes about 40 minutes.",
            "Consumers use the cooperative-sticky partition assignor so that a rebalance only moves the partitions that need to move. If a group rebalances repeatedly, check that max.poll.interval.ms is larger than the longest time a batch of records takes to process; the default for our services is 5 minutes.",
        ]),
        ("Adding partitions", [
            "Partitions can be added to a topic but never removed. Adding partitions changes which partition a key maps to, so ordering for existing keys is only guaranteed for new messages. Coordinate with the owning team before increasing partitions on any keyed topic.",
        ]),
    ],
    [
        ("Incident response", [
            "When paged, acknowledge the alert within 5 minutes and post in the incident channel. For a severity 1 incident, where orders cannot be placed, start a video bridge and appoint an incident commander within 15 minutes.",
            "Do not delete topics, reset consumer offsets or change retention during an incident without approval from the incident commander. Resetting offsets can replay or skip millions of orders.",
        ]),
        ("Disaster recovery", [
            "Data is mirrored to a standby cluster in a second region using MirrorMaker 2. The recovery point objective is 5 minutes and the recovery time objective is 30 minutes. Failover to the standby cluster is tested every quarter during a scheduled game day.",
        ]),
        ("Contacts", [
            "The platform team owns the cluster. During business hours, ask in the platform-help channel. Outside business hours, page the platform on-call through PagerDuty using the Kafka Platform service.",
        ]),
    ],
]

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    build("Northwind Employee Handbook.pdf", "Northwind Labs Employee Handbook", "Version 2026.1 · Internal", HANDBOOK)
    build("Aurora T3 Thermostat Manual.pdf", "Aurora T3 Smart Thermostat", "Installation and User Manual", THERMOSTAT)
    build("Kafka Operations Runbook.pdf", "Orders Kafka Cluster: Operations Runbook", "Halcyon Commerce Platform Team", KAFKA)
    print(f"Wrote sample PDFs to {OUT}")
