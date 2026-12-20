#pragma once
#include <algorithm>
#include <cmath>

// Use the same input scale and per-weapon zoom as the default browser
// controls. Keep predicted ADS for simulation, optic and camera presentation.
struct FPortAim
{
    static constexpr double Aspect=16./9.;
    static constexpr double Radians=.00225;
    static constexpr int ZoomDegrees[]={16,18,15,14,29,12,13,18,49,19,20};
    static int Zoom(int Gun)
    {
        return Gun>=0&&Gun<int(sizeof(ZoomDegrees)/sizeof(int))?ZoomDegrees[Gun]:18;
    }
    static double Field(int Gun,double Speed,double Blend)
    {
        return 74.+std::clamp((Speed-5.)*2.,0.,8.)-Blend*Zoom(Gun);
    }
    // Fractional power of the original 144 Hz pose-then-lens update.
    // The lens follows the moving pose throughout the interval. Feeding it
    // only the final pose would still accelerate zoom on a long frame.
    struct FView { double Pose, VerticalFov; };
    static FView StepView(FView View,double Target,int Gun,double Speed,double Dt)
    {
        if(Dt<=0.)return View;
        constexpr double Hz=144.,A=1.-28./Hz,B=1.-16./Hz;
        const double Arm=std::pow(A,Hz*Dt),Lens=std::pow(B,Hz*Dt);
        const double Carry=(1.-B)*A*(Lens-Arm)/(B-A);
        const double Offset=View.Pose-Target;
        return {Target+Arm*Offset,View.VerticalFov+
            (Field(Gun,Speed,Target)-View.VerticalFov)*(1.-Lens)-Zoom(Gun)*Carry*Offset};
    }
    static double Horizontal(double Vertical,double Ratio=Aspect)
    {
        constexpr double Half=.008726646259971648;
        return std::atan(std::tan(Vertical*Half)*Ratio)/Half;
    }
    static double Vertical(double Degrees,double Ratio=Aspect)
    {
        return Horizontal(Degrees,1./Ratio);
    }

    // Retain only the direction of unacknowledged aim steps. A late snapshot
    // must not restart the zoom, or keep it latched after a quick release.
    enum class EStep : unsigned char { Lower, Raise, Hold, Clear };
    static constexpr int Capacity=32;
    EStep Steps[Capacity]{};
    int Start=0,Weapon=-1;
    double Fraction=0.,Ticks=0.;
    static double Scale(int Gun,double Blend){return Radians*(1.-Blend*(Gun==8?.69:.35));}
    double Gain() const {return Scale(Weapon,Fraction);}

    void Advance(EStep Step)
    {
        if(Step==EStep::Clear||Ticks<=0.)Fraction=0.;
        else if(Step!=EStep::Hold){
            Fraction=std::clamp(Fraction+(Step==EStep::Raise?1.:-1.4)/Ticks,0.,1.);
            if(Fraction>.99999)Fraction=1.;
        }
    }
    void Reset(int Sequence)
    {
        Start=Sequence;
        Fraction=0.;
    }
    void Rebase(int Sequence,int Confirmed,int Gun,double AimTicks,double Actual,bool ResetView)
    {
        if(ResetView||Gun!=Weapon)Reset(Sequence);
        Weapon=Gun;Ticks=AimTicks;
        Fraction=ResetView?0.:std::clamp(Actual,0.,1.);
        const int First=std::max(Start,std::max(Confirmed,Sequence-Capacity));
        for(int I=First+1;I<=Sequence;++I)Advance(Steps[I%Capacity]);
    }
    void Send(int Sequence,int Buttons,bool Blocked,bool Disabled)
    {
        const EStep Step=Disabled?EStep::Clear:(Buttons&16384)?EStep::Hold:
            ((Buttons&128)&&!Blocked)?EStep::Raise:EStep::Lower;
        Steps[Sequence%Capacity]=Step;
        Advance(Step);
    }
};

// Integrate the previous button state up to each observed input edge. A
// snapshot may correct the simulated ADS fraction, but replaying commands
// must never accelerate a mouse movement. Mirrors pointer.mjs in seconds.
struct FPortPointer
{
    double At=0.,Blend=0.;
    int Weapon=-1;
    bool Raising=false;

    void Reset(){Weapon=-1;Blend=0.;Raising=false;At=0.;}
    double Sample(double Now,int Gun,double Ticks,bool Aim,bool Blocked,bool Disabled)
    {
        if(Disabled||Ticks<=0.){Reset();return 0.;}
        if(Weapon!=Gun){Weapon=Gun;Blend=0.;At=Now;}
        const double Elapsed=std::max(0.,Now-At);
        Blend=std::clamp(Blend+Elapsed*60.*(Raising?1.:-1.4)/Ticks,0.,1.);
        At=std::max(At,Now);
        Raising=Aim&&!Blocked;
        return Blend;
    }
};
