from predict import predict_vendor
import random


def run_tests():
    print("\n=== TESTING MODEL ===\n")

    # BAD CASE
    bad = {
        f"CL{str(i).zfill(2)}": 0
        for i in range(1, 31)
    }
    print("BAD:", predict_vendor(bad))

    # GOOD CASE
    good = {
        f"CL{str(i).zfill(2)}": 1
        for i in range(1, 31)
    }
    print("GOOD:", predict_vendor(good))

    # MID CASE
    mid = {
        f"CL{str(i).zfill(2)}": 1 if i <= 15 else 0
        for i in range(1, 31)
    }
    print("MID:", predict_vendor(mid))

    # RANDOM CASE
    rand = {
        f"CL{str(i).zfill(2)}": random.choice([0, 1])
        for i in range(1, 31)
    }
    print("RANDOM:", predict_vendor(rand))

    print("\n=== DONE ===\n")


if __name__ == "__main__":
    run_tests()
