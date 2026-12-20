#include "PortPawn.h"

// A critically damped view-model spring, independent of the camera ray.
// Local button edges begin recovery before the next host snapshot.
void APortPawn::AdvanceBreaker(bool Visible,bool Sprint,bool Busy,double Speed,double Dt)
{
    if(!Visible||!bBreakerVisible){
        BreakerLift=BreakerVelocity=BreakerGuard=BreakerTurn=0.;
        BreakerYaw=Yaw;
    }
    bBreakerVisible=Visible;
    if(!Visible)return;
    BreakerGuard=(Held&256)?.26:FMath::Max(0.,BreakerGuard-Dt);
    const bool Urgent=Busy||BreakerGuard>0.||(Held&(128|1024|2048|8192));
    const double Target=Sprint&&!Urgent?FMath::SmoothStep(5.22,6.48,Speed):0.;
    const double Rate=Urgent?67.:Target>BreakerLift?20.:30.;
    const double Error=BreakerLift-Target,B=BreakerVelocity+Rate*Error,Decay=FMath::Exp(-Rate*Dt);
    BreakerLift=FMath::Clamp(Target+(Error+B*Dt)*Decay,0.,1.);
    BreakerVelocity=(BreakerVelocity-Rate*B*Dt)*Decay;
    if(FMath::Abs(BreakerLift-Target)<.0005&&FMath::Abs(BreakerVelocity)<.05){
        BreakerLift=Target;
        BreakerVelocity=0.;
    }
    BreakerTurn=FMath::Clamp(BreakerTurn*FMath::Exp(-14.*Dt)+.44*FMath::FindDeltaAngleRadians(BreakerYaw,Yaw),-.049,.049);
    BreakerYaw=Yaw;
}

void APortPawn::RaiseBreaker(FVector& Origin,FRotator& Facing) const
{
    const double Lift=BreakerLift,Arc=FMath::Sin(UE_DOUBLE_PI*Lift);
    const double Stride=FMath::Sin(StepPhase),Foot=FMath::Sin(2.*StepPhase-.55);
    // Move outboard before lifting. Rotate in eye space so the weapon
    // follows a vertical look across the pole without a yaw discontinuity.
    const FQuat EyeBasis=View.Quaternion();
    // At speed carry the stock 32.9 cm forward and 32.2 cm to the right.
    // Keep the support hand travelling with the pump through every reversal.
    Origin+=EyeBasis.RotateVector(FVector((-20.6+.6*Stride)*Lift-3.7*Arc,11.1*Lift+3.3*Arc,(.2+.6*Foot)*Lift));
    const double Elevation=Facing.Pitch-View.Pitch+FMath::RadiansToDegrees((1.186+.026*Foot)*Lift);
    const double Heading=Facing.Yaw-View.Yaw+5.*Lift+
        FMath::RadiansToDegrees((.106-BreakerTurn-.015*Stride)*Lift+.072*Arc);
    // Present the side of the receiver instead of lining the forearm
    // up with the bore. The wrists retain their original attachment.
    const double Bank=Facing.Roll-View.Roll-FMath::RadiansToDegrees((-.79+.031*Stride-.6*BreakerTurn)*Lift);
    Facing=(EyeBasis*FRotator(Elevation,0.,0.).Quaternion()*FRotator(0.,Heading,Bank).Quaternion()).Rotator();
}
